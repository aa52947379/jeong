"use strict";

const { app, BrowserWindow, Menu, session, dialog } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 51423;

// ── MIME 타입 매핑 ──────────────────────────────────────────────────────────────
const MIME = {
  ".html":  "text/html; charset=utf-8",
  ".js":    "application/javascript",
  ".mjs":   "application/javascript",
  ".css":   "text/css",
  ".json":  "application/json",
  ".png":   "image/png",
  ".jpg":   "image/jpeg",
  ".jpeg":  "image/jpeg",
  ".gif":   "image/gif",
  ".svg":   "image/svg+xml",
  ".ico":   "image/x-icon",
  ".woff":  "font/woff",
  ".woff2": "font/woff2",
  ".ttf":   "font/ttf",
  ".bin":   "application/octet-stream",
  ".wasm":  "application/wasm",
  ".txt":   "text/plain",
  ".map":   "application/json",
};

// ── out/ 경로 자동 탐색 ────────────────────────────────────────────────────────
// 패키징 여부에 따라 경로가 달라지므로 후보들을 순서대로 확인합니다.
function findOutDir() {
  const candidates = [
    // 1) 설치된 exe: extraResources → resources/out
    path.join(process.resourcesPath, "out"),
    // 2) electron-builder --dir 테스트용 (win-unpacked 내부)
    path.join(process.resourcesPath, "app", "out"),
    // 3) 소스에서 직접 실행: 프로젝트 루트/out
    path.join(app.getAppPath(), "out"),
    // 4) main.js 기준 상대 경로
    path.join(__dirname, "../out"),
  ];

  for (const dir of candidates) {
    const indexHtml = path.join(dir, "index.html");
    if (fs.existsSync(indexHtml)) {
      console.log("[FaceAuth] out/ 경로 확인:", dir);
      return dir;
    }
  }

  // 못 찾으면 시도한 경로 목록 반환 (에러 메시지용)
  return { notFound: true, tried: candidates };
}

// ── 정적 파일 HTTP 서버 ──────────────────────────────────────────────────────────
function createStaticServer(outDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent(req.url.split("?")[0]);

      // 후행 슬래시 제거 (루트 제외)
      if (urlPath !== "/" && urlPath.endsWith("/")) {
        urlPath = urlPath.slice(0, -1);
      }

      // 파일 후보 순서대로 탐색
      const candidates = [
        path.join(outDir, urlPath),                  // 정확한 경로
        path.join(outDir, urlPath + ".html"),        // .html 추가
        path.join(outDir, urlPath, "index.html"),    // 디렉터리/index.html
        path.join(outDir, "index.html"),             // SPA 폴백
      ];

      for (const candidate of candidates) {
        try {
          if (fs.statSync(candidate).isFile()) {
            const ext = path.extname(candidate).toLowerCase();
            res.writeHead(200, {
              "Content-Type": MIME[ext] || "application/octet-stream",
              "Cache-Control": "no-cache",
            });
            fs.createReadStream(candidate).pipe(res);
            return;
          }
        } catch {
          // 다음 후보로
        }
      }

      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("404 Not Found: " + urlPath);
    });

    server.listen(PORT, "127.0.0.1", () => {
      console.log(`[FaceAuth] 서버 시작: http://127.0.0.1:${PORT}`);
      resolve(server);
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        // 포트 이미 사용 중이면 그냥 연결 (이미 실행 중인 인스턴스)
        console.warn(`[FaceAuth] 포트 ${PORT} 이미 사용 중 - 기존 서버 재사용`);
        resolve(null);
      } else {
        reject(err);
      }
    });
  });
}

// ── BrowserWindow 생성 ────────────────────────────────────────────────────────
let mainWindow = null;

function createWindow(outDir) {
  // 아이콘은 out/favicon.ico (Next.js가 public/을 out/에 복사)
  const iconPath = path.join(outDir, "favicon.ico");

  mainWindow = new BrowserWindow({
    width: 430,
    height: 900,
    minWidth: 360,
    minHeight: 640,
    resizable: true,
    title: "FaceAuth",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadURL(`http://127.0.0.1:${PORT}`);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// ── 앱 라이프사이클 ───────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  // out/ 경로 탐색
  const result = findOutDir();

  if (result && result.notFound) {
    dialog.showErrorBox(
      "FaceAuth - 시작 오류",
      "앱 파일(out/index.html)을 찾을 수 없습니다.\n\n" +
        "다음 경로들을 확인했지만 모두 없었습니다:\n" +
        result.tried.join("\n") +
        "\n\n해결 방법: 프로젝트 폴더에서 'npm run build'를 먼저 실행하세요."
    );
    app.quit();
    return;
  }

  const outDir = result;

  // 카메라(media) 권한 자동 허용
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      callback(permission === "media");
    }
  );

  try {
    await createStaticServer(outDir);
    createWindow(outDir);
  } catch (err) {
    dialog.showErrorBox(
      "FaceAuth - 서버 오류",
      "내부 서버를 시작할 수 없습니다.\n\n" + err.message
    );
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0 && mainWindow === null) {
    // out 경로 재탐색 후 창 생성
    const outDir = findOutDir();
    if (outDir && !outDir.notFound) createWindow(outDir);
  }
});
