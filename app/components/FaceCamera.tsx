"use client";

import { useEffect, useRef, useState } from "react";

export interface FaceResult {
  count: number;
  score: number;
  landmarks: number;
  /** 128차원 얼굴 특징 벡터. extractDescriptor=true 일 때만 포함. */
  descriptor?: number[];
}

interface Props {
  onDetection?: (result: FaceResult) => void;
  width?: number;
  height?: number;
  /** true 이면 faceRecognitionNet 을 추가 로드해 descriptor 를 추출한다. */
  extractDescriptor?: boolean;
}

// ── Canvas 드로잉 헬퍼 ────────────────────────────────────────────────────────

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBoundingBox(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number
) {
  ctx.save();
  // 외부 glow
  ctx.strokeStyle = "#6366f1";
  ctx.lineWidth = 2.5;
  ctx.shadowColor = "rgba(99,102,241,0.85)";
  ctx.shadowBlur = 16;
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  // 내부 밝은 선
  ctx.strokeStyle = "rgba(165,180,252,0.4)";
  ctx.lineWidth = 1;
  ctx.shadowBlur = 3;
  drawRoundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 8);
  ctx.stroke();
  ctx.restore();
}

function drawCornerAccents(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, len = 16
) {
  const corners: [number, number, number, number, number, number][] = [
    [x,     y,     x + len, y,     x,     y + len],
    [x + w, y,     x+w-len, y,     x + w, y + len],
    [x,     y + h, x + len, y + h, x,     y+h-len],
    [x + w, y + h, x+w-len, y + h, x + w, y+h-len],
  ];
  ctx.save();
  ctx.strokeStyle = "#818cf8";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(129,140,248,0.9)";
  ctx.shadowBlur = 10;
  corners.forEach(([ax, ay, bx, by, cx, cy]) => {
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ax, ay);
    ctx.lineTo(cx, cy);
    ctx.stroke();
  });
  ctx.restore();
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, score: number
) {
  const text = `${Math.round(score * 100)}% 인식됨`;
  const bw = 76, bh = 20;
  const bx = x;
  const by = Math.max(0, y - bh - 5);

  ctx.save();
  ctx.fillStyle = "rgba(79,70,229,0.88)";
  drawRoundedRect(ctx, bx, by, bw, bh, 5);
  ctx.fill();
  ctx.fillStyle = "#e0e7ff";
  ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(text, bx + 7, by + 14);
  ctx.restore();
}

// 68-point landmark 영역별 색상
const LANDMARK_REGIONS: [number, number, string][] = [
  [0,  16, "rgba(99,102,241,0.55)"],
  [17, 21, "rgba(167,139,250,0.9)"],
  [22, 26, "rgba(167,139,250,0.9)"],
  [27, 30, "rgba(196,181,253,0.9)"],
  [31, 35, "rgba(196,181,253,0.9)"],
  [36, 41, "rgba(99,102,241,1)"],
  [42, 47, "rgba(99,102,241,1)"],
  [48, 59, "rgba(165,180,252,0.9)"],
  [60, 67, "rgba(224,231,255,0.85)"],
];

function drawLandmarks(
  ctx: CanvasRenderingContext2D,
  positions: Array<{ x: number; y: number }>
) {
  positions.forEach((pt, i) => {
    const region = LANDMARK_REGIONS.find(([s, e]) => i >= s && i <= e);
    const color = region?.[2] ?? "rgba(165,180,252,0.7)";
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

// ── FaceCamera 컴포넌트 ───────────────────────────────────────────────────────

export default function FaceCamera({
  onDetection,
  width = 280,
  height = 280,
  extractDescriptor = false,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runningRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const onDetectionRef = useRef(onDetection);
  onDetectionRef.current = onDetection;

  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [loadMsg, setLoadMsg] = useState("AI 모델 초기화 중...");
  const [faceCount, setFaceCount] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [landmarkCount, setLandmarkCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const faceapi = await import("face-api.js");
        if (cancelled) return;

        setLoadMsg("얼굴 감지 모델 로딩 중...");
        const modelLoads = [
          faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
          faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
        ];
        if (extractDescriptor) {
          modelLoads.push(faceapi.nets.faceRecognitionNet.loadFromUri("/models"));
        }
        await Promise.all(modelLoads);
        if (cancelled) return;

        setLoadMsg("카메라 연결 중...");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      runningRef.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [extractDescriptor]);

  const handlePlay = async () => {
    setPhase("ready");
    runningRef.current = true;

    const faceapi = await import("face-api.js");
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 });
    const displaySize = { width, height };

    const loop = async () => {
      if (!runningRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (video && canvas && ctx && video.readyState >= 2) {
        faceapi.matchDimensions(canvas, displaySize);

        // descriptor 추출 여부에 따라 다른 체인 사용
        let detections;
        if (extractDescriptor) {
          detections = await faceapi
            .detectAllFaces(video, options)
            .withFaceLandmarks()
            .withFaceDescriptors();
        } else {
          detections = await faceapi
            .detectAllFaces(video, options)
            .withFaceLandmarks();
        }

        const resized = faceapi.resizeResults(detections, displaySize);

        ctx.clearRect(0, 0, width, height);

        resized.forEach((det) => {
          const { x, y, width: bw, height: bh } = det.detection.box;
          drawBoundingBox(ctx, x, y, bw, bh);
          drawCornerAccents(ctx, x, y, bw, bh);
          drawBadge(ctx, x, y, det.detection.score);
          drawLandmarks(ctx, det.landmarks.positions);
        });

        const count = resized.length;
        const score = resized[0]?.detection.score ?? 0;
        const lmCount = resized[0]?.landmarks.positions.length ?? 0;

        // descriptor (Float32Array → number[])
        let descriptor: number[] | undefined;
        if (extractDescriptor && count > 0) {
          // withFaceDescriptors() 일 때 descriptor 가 있음
          const d = (resized[0] as { descriptor?: Float32Array }).descriptor;
          if (d) descriptor = Array.from(d);
        }

        setFaceCount(count);
        setConfidence(count > 0 ? Math.round(score * 100) : 0);
        setLandmarkCount(count > 0 ? lmCount : 0);
        onDetectionRef.current?.({ count, score, landmarks: lmCount, descriptor });
      }

      if (runningRef.current) requestAnimationFrame(loop);
    };

    loop();
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* 카메라 뷰 */}
      <div
        className="relative overflow-hidden rounded-2xl"
        style={{ width, height, background: "#080d1a", flexShrink: 0 }}
      >
        {phase === "loading" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4">
            <div
              className="h-10 w-10 rounded-full border-2 border-transparent"
              style={{
                borderTopColor: "#6366f1",
                borderRightColor: "#818cf8",
                animation: "spin 0.8s linear infinite",
              }}
            />
            <p className="text-xs px-6 text-center" style={{ color: "rgba(165,180,252,0.7)" }}>
              {loadMsg}
            </p>
          </div>
        )}

        {phase === "error" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.4)" }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"
                  stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="1" y1="1" x2="23" y2="23" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </div>
            <p className="text-xs text-center px-6" style={{ color: "rgba(255,255,255,0.45)" }}>
              카메라를 사용할 수 없습니다.<br />브라우저 권한을 확인해 주세요.
            </p>
          </div>
        )}

        <video
          ref={videoRef}
          width={width}
          height={height}
          onPlay={handlePlay}
          muted
          playsInline
          autoPlay
          style={{ display: "block", objectFit: "cover", transform: "scaleX(-1)" }}
        />

        <canvas
          ref={canvasRef}
          className="absolute top-0 left-0"
          style={{ transform: "scaleX(-1)", pointerEvents: "none" }}
        />

        {/* 얼굴 미감지 시 가이드 모서리 */}
        {phase === "ready" && faceCount === 0 && (
          <>
            {["top-3 left-3 border-t-2 border-l-2", "top-3 right-3 border-t-2 border-r-2",
              "bottom-3 left-3 border-b-2 border-l-2", "bottom-3 right-3 border-b-2 border-r-2"].map((cls, i) => (
              <div key={i} className={`absolute h-7 w-7 ${cls}`} style={{ borderColor: "rgba(99,102,241,0.4)" }} />
            ))}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center">
              <div className="rounded-full px-3 py-1"
                style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(99,102,241,0.3)" }}>
                <p className="text-xs" style={{ color: "rgba(165,180,252,0.8)" }}>얼굴을 카메라 앞에 위치시키세요</p>
              </div>
            </div>
          </>
        )}

        {/* 감지 성공 시 상단 뱃지 */}
        {phase === "ready" && faceCount > 0 && (
          <div className="absolute top-3 left-0 right-0 flex justify-center">
            <div className="flex items-center gap-1.5 rounded-full px-3 py-1"
              style={{ background: "rgba(34,197,94,0.2)", border: "1px solid rgba(34,197,94,0.45)" }}>
              <div className="h-1.5 w-1.5 rounded-full" style={{ background: "#22c55e" }} />
              <span className="text-xs font-medium" style={{ color: "#4ade80" }}>얼굴 감지됨</span>
            </div>
          </div>
        )}
      </div>

      {/* 하단 통계 바 */}
      {phase === "ready" && (
        <div className="flex w-full items-center justify-between rounded-xl px-4 py-2.5"
          style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full transition-all duration-300"
              style={{
                background: faceCount > 0 ? "#22c55e" : "rgba(255,255,255,0.2)",
                boxShadow: faceCount > 0 ? "0 0 6px #22c55e" : "none",
              }}
            />
            <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>
              {faceCount > 0 ? `${faceCount}명 감지` : "감지 중..."}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-xs font-bold" style={{ color: "#a5b4fc" }}>{confidence}%</p>
              <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.25)" }}>신뢰도</p>
            </div>
            <div className="h-6 w-px" style={{ background: "rgba(255,255,255,0.08)" }} />
            <div className="text-center">
              <p className="text-xs font-bold" style={{ color: "#a5b4fc" }}>{landmarkCount}</p>
              <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.25)" }}>특징점</p>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
