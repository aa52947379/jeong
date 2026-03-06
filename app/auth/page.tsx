"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import FaceCamera, { FaceResult } from "../components/FaceCamera";
import { getAllFaceUsers, FaceUser } from "../lib/supabase";

type Step = "loading" | "ready" | "verifying" | "success" | "fail";

// 85% 이상 일치율이 이 시간(ms) 동안 유지되면 인증 성공
const SUCCESS_HOLD_MS = 2000;
// 인증 성공 최소 일치율 (%)
const MIN_SIMILARITY = 85;

// ── 유사도 계산 ──────────────────────────────────────────────────────────────
// face-api.js 유클리드 거리 → 백분율 변환
// distance 0.0 = 100%, 0.1 = 90%, 0.4 ≈ 60%, 0.6+ = 0%
function distanceToSimilarity(distance: number): number {
  return Math.round(Math.max(0, Math.min(100, (1 - distance) * 100)));
}

export default function AuthPage() {
  const [step, setStep] = useState<Step>("loading");
  const [loadedUsers, setLoadedUsers] = useState<FaceUser[]>([]);
  const [dbError, setDbError] = useState("");

  // 인증 중 실시간 상태
  const [similarity, setSimilarity] = useState(0);
  const [matchedName, setMatchedName] = useState("");
  const [holdProgress, setHoldProgress] = useState(0); // 90% 유지 시간 (0-100%)

  // 인증 결과
  const [finalSimilarity, setFinalSimilarity] = useState(0);
  const [finalName, setFinalName] = useState("");
  const [authTime, setAuthTime] = useState("");

  const faceMatcherRef = useRef<import("face-api.js").FaceMatcher | null>(null);
  const highSinceRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // setInterval 스테일 클로저 방지용 ref
  const currentSimilarityRef = useRef(0);
  const currentNameRef = useRef("");

  // ── Supabase에서 등록 데이터 로드 ─────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const { data, error } = await getAllFaceUsers();
      if (error) {
        setDbError(error);
        setStep("ready"); // 에러여도 UI는 보여줌
        return;
      }
      setLoadedUsers(data);
      setStep("ready");
    })();
  }, []);

  // FaceMatcher 생성 (등록된 사용자 데이터 → 비교 엔진)
  useEffect(() => {
    if (loadedUsers.length === 0) return;

    (async () => {
      const faceapi = await import("face-api.js");
      const labeled = loadedUsers.map(
        (user) =>
          new faceapi.LabeledFaceDescriptors(user.name, [
            Float32Array.from(user.descriptor),
          ])
      );
      // 0.6 = face-api 기본 임계값 (거리)
      faceMatcherRef.current = new faceapi.FaceMatcher(labeled, 0.6);
    })();
  }, [loadedUsers]);

  // ── 실시간 얼굴 비교 콜백 ────────────────────────────────────────────────
  const handleDetection = useCallback(
    (result: FaceResult) => {
      if (completedRef.current || !result.descriptor) return;

      if (result.count === 0 || !faceMatcherRef.current) {
        setSimilarity(0);
        setMatchedName("");
        highSinceRef.current = null;
        return;
      }

      const descriptor = Float32Array.from(result.descriptor);
      const match = faceMatcherRef.current.findBestMatch(descriptor);
      const sim = distanceToSimilarity(match.distance);
      const name = match.label !== "unknown" ? match.label : "";

      setSimilarity(sim);
      setMatchedName(name);
      // 인터벌 콜백에서 최신 값을 읽을 수 있도록 ref 동기화
      currentSimilarityRef.current = sim;
      currentNameRef.current = name;

      if (sim >= MIN_SIMILARITY && name) {
        if (highSinceRef.current === null) {
          highSinceRef.current = Date.now();
        }
      } else {
        highSinceRef.current = null;
        setHoldProgress(0);
      }
    },
    []
  );

  // 90% 유지 시간 추적 인터벌
  useEffect(() => {
    if (step !== "verifying") return;

    holdIntervalRef.current = setInterval(() => {
      if (highSinceRef.current === null) {
        setHoldProgress(0);
        return;
      }
      const elapsed = Date.now() - highSinceRef.current;
      const pct = Math.min(100, Math.round((elapsed / SUCCESS_HOLD_MS) * 100));
      setHoldProgress(pct);

      if (pct >= 100 && !completedRef.current) {
        completedRef.current = true;
        clearInterval(holdIntervalRef.current!);
        // ref에서 최신 값 읽기 (stale closure 방지)
        setFinalSimilarity(currentSimilarityRef.current);
        setFinalName(currentNameRef.current);
        setAuthTime(new Date().toLocaleTimeString("ko-KR"));
        setStep("success");
      }
    }, 100);

    return () => {
      if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    };
  // similarity, matchedName 는 ref 대신 state 라 의존성에 넣으면 인터벌이 재생성됨
  // 대신 handleDetection 에서 직접 ref 갱신하는 방식으로 처리
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const startVerify = () => {
    if (loadedUsers.length === 0) return;
    completedRef.current = false;
    highSinceRef.current = null;
    setSimilarity(0);
    setMatchedName("");
    setHoldProgress(0);
    setStep("verifying");
  };

  const reset = () => {
    completedRef.current = false;
    highSinceRef.current = null;
    currentSimilarityRef.current = 0;
    currentNameRef.current = "";
    setSimilarity(0);
    setMatchedName("");
    setHoldProgress(0);
    setStep("ready");
  };

  // 유사도 바 색상
  const simColor =
    similarity >= MIN_SIMILARITY
      ? "#22c55e"
      : similarity >= 70
      ? "#f59e0b"
      : "#6366f1";

  const bgOrb =
    step === "success"
      ? "radial-gradient(circle, #22c55e 0%, transparent 70%)"
      : step === "fail"
      ? "radial-gradient(circle, #ef4444 0%, transparent 70%)"
      : "radial-gradient(circle, #6366f1 0%, transparent 70%)";

  return (
    <main
      className="relative flex min-h-screen flex-col items-center overflow-hidden px-5 py-12"
      style={{ background: "linear-gradient(160deg, #0a0f1e 0%, #0d1528 60%, #0a1020 100%)" }}
    >
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full opacity-15 transition-all duration-700"
        style={{ background: bgOrb }} />

      {/* 헤더 */}
      <header className="z-10 w-full max-w-sm">
        <div className="flex items-center gap-3">
          <Link href="/">
            <button className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M15 18l-6-6 6-6" stroke="rgba(255,255,255,0.6)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </Link>
          <div>
            <h1 className="text-base font-semibold" style={{ color: "#e8eaf6" }}>인증 시작</h1>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>얼굴 인증으로 로그인</p>
          </div>
          <div className="ml-auto flex items-center gap-1.5 rounded-full px-3 py-1"
            style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)" }}>
            <div className="glow-dot h-1.5 w-1.5 rounded-full" style={{ background: "#22c55e" }} />
            <span className="text-xs font-medium" style={{ color: "#4ade80" }}>암호화됨</span>
          </div>
        </div>
      </header>

      {/* ── Supabase 로딩 ── */}
      {step === "loading" && (
        <section className="z-10 mt-20 flex flex-col items-center gap-4">
          <div className="h-10 w-10 rounded-full border-2 border-transparent"
            style={{ borderTopColor: "#6366f1", borderRightColor: "#818cf8", animation: "spin 0.8s linear infinite" }} />
          <p className="text-sm" style={{ color: "rgba(165,180,252,0.7)" }}>등록 데이터 불러오는 중...</p>
        </section>
      )}

      {/* ── 대기 화면 ── */}
      {step === "ready" && (
        <section className="z-10 mt-8 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          {/* DB 에러 알림 */}
          {dbError && (
            <div className="w-full rounded-2xl p-4"
              style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)" }}>
              <p className="text-xs" style={{ color: "#f87171" }}>
                DB 연결 오류: {dbError}
              </p>
            </div>
          )}

          {/* 등록된 사용자 없음 */}
          {!dbError && loadedUsers.length === 0 && (
            <div className="w-full rounded-2xl p-4 text-center"
              style={{ background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.2)" }}>
              <p className="text-sm font-medium" style={{ color: "#a5b4fc" }}>등록된 얼굴이 없습니다</p>
              <p className="mt-1 text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>먼저 얼굴 등록을 진행해 주세요</p>
            </div>
          )}

          {/* 가이드 프레임 */}
          <div className="relative flex h-60 w-60 items-center justify-center rounded-3xl"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
            {["top-4 left-4 border-t-2 border-l-2", "top-4 right-4 border-t-2 border-r-2",
              "bottom-4 left-4 border-b-2 border-l-2", "bottom-4 right-4 border-b-2 border-r-2"].map((cls, i) => (
              <div key={i} className={`absolute h-8 w-8 ${cls}`} style={{ borderColor: "#6366f1" }} />
            ))}
            <svg width="72" height="88" viewBox="0 0 100 110" fill="none" opacity="0.2">
              <ellipse cx="50" cy="48" rx="32" ry="38" stroke="#a5b4fc" strokeWidth="1.5"/>
              <circle cx="37" cy="42" r="5" stroke="#a5b4fc" strokeWidth="1"/>
              <circle cx="63" cy="42" r="5" stroke="#a5b4fc" strokeWidth="1"/>
              <path d="M38 64 Q50 72 62 64" stroke="#a5b4fc" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
            </svg>
            <p className="absolute bottom-4 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
              인증 시작을 눌러주세요
            </p>
          </div>

          {/* 등록된 사용자 목록 */}
          {loadedUsers.length > 0 && (
            <div className="card-glass w-full rounded-2xl p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.3)" }}>
                등록된 사용자 ({loadedUsers.length}명)
              </p>
              <div className="flex flex-col gap-2">
                {loadedUsers.slice(0, 3).map((user) => (
                  <div key={user.id} className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold"
                      style={{ background: "rgba(99,102,241,0.2)", color: "#a5b4fc" }}>
                      {user.name.charAt(0)}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium" style={{ color: "#e8eaf6" }}>{user.name}</p>
                      <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>128차원 벡터 등록됨</p>
                    </div>
                    <div className="h-1.5 w-1.5 rounded-full" style={{ background: "#22c55e" }} />
                  </div>
                ))}
                {loadedUsers.length > 3 && (
                  <p className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                    외 {loadedUsers.length - 3}명...
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            onClick={startVerify}
            disabled={loadedUsers.length === 0}
            className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white disabled:opacity-40"
          >
            <div className="flex items-center justify-center gap-2.5">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" fill="white" opacity="0.9"/>
                <path d="M9 12l2 2 4-4" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              인증 시작
            </div>
          </button>

          {loadedUsers.length === 0 && (
            <Link href="/register" className="block w-full">
              <button className="btn-secondary w-full rounded-2xl py-4 text-base font-semibold" style={{ color: "#a5b4fc" }}>
                얼굴 등록하러 가기
              </button>
            </Link>
          )}
        </section>
      )}

      {/* ── 인증 중 ── */}
      {step === "verifying" && (
        <section className="z-10 mt-5 flex w-full max-w-sm flex-1 flex-col items-center gap-4 animate-fade-in-up">
          <FaceCamera width={280} height={280} extractDescriptor onDetection={handleDetection} />

          {/* 실시간 일치율 */}
          <div className="w-full">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium" style={{ color: "#a5b4fc" }}>
                  {matchedName ? `${matchedName} 일치율` : "얼굴 대조 중..."}
                </span>
                {similarity >= MIN_SIMILARITY && matchedName && (
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ background: "rgba(34,197,94,0.2)", color: "#4ade80" }}>
                    인증 가능
                  </span>
                )}
              </div>
              <span className="text-xl font-black transition-all duration-200"
                style={{ color: simColor }}>
                {similarity}%
              </span>
            </div>

            {/* 일치율 바 */}
            <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
              <div className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${similarity}%`,
                  background: `linear-gradient(90deg, #6366f1, ${simColor})`,
                  boxShadow: `0 0 10px ${simColor}60`,
                }} />
            </div>

            {/* 90% 유지 진행바 */}
            {similarity >= MIN_SIMILARITY && (
              <div className="mt-2">
                <div className="mb-1 flex justify-between">
                  <span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>인증 유지 중</span>
                  <span className="text-xs font-bold" style={{ color: "#22c55e" }}>{holdProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full transition-all duration-100"
                    style={{
                      width: `${holdProgress}%`,
                      background: "linear-gradient(90deg, #22c55e, #4ade80)",
                      boxShadow: "0 0 8px rgba(34,197,94,0.6)",
                    }} />
                </div>
              </div>
            )}
          </div>

          {/* 안내 메시지 */}
          <div className="card-glass w-full rounded-xl p-4">
            <div className="flex flex-col gap-2">
              {[
                { label: "얼굴 감지", done: similarity > 0 },
                { label: `일치율 ${MIN_SIMILARITY}% 이상`, done: similarity >= MIN_SIMILARITY },
                { label: `${SUCCESS_HOLD_MS / 1000}초 유지`, done: holdProgress >= 100 },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-3">
                  <div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full transition-all duration-300"
                    style={{
                      background: item.done ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.06)",
                      border: `1px solid ${item.done ? "rgba(34,197,94,0.5)" : "rgba(255,255,255,0.1)"}`,
                    }}>
                    {item.done && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                        <path d="M5 13l4 4L19 7" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </div>
                  <span className="text-sm transition-all duration-300"
                    style={{ color: item.done ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.3)" }}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button onClick={reset} className="btn-secondary w-full rounded-2xl py-3 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>
            취소
          </button>
        </section>
      )}

      {/* ── 인증 성공 ── */}
      {step === "success" && (
        <section className="z-10 mt-8 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          <div className="relative flex h-36 w-36 items-center justify-center rounded-full"
            style={{ background: "rgba(34,197,94,0.12)", border: "1.5px solid rgba(34,197,94,0.5)" }}>
            <div className="absolute inset-0 rounded-full"
              style={{ animation: "pulse-ring 1.5s ease-out infinite", border: "2px solid rgba(34,197,94,0.3)" }} />
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" fill="rgba(34,197,94,0.15)"/>
              <path d="M7 13l3 3 7-7" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>

          <div className="text-center">
            <h2 className="text-2xl font-bold" style={{ color: "#e8eaf6" }}>인증 완료</h2>
            <p className="mt-1 text-base font-medium" style={{ color: "#4ade80" }}>
              환영합니다, <span style={{ color: "#a5b4fc" }}>{finalName}</span>님!
            </p>
          </div>

          {/* 인증 결과 카드 */}
          <div className="card-glass w-full rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2">
              <div className="h-2 w-2 rounded-full" style={{ background: "#22c55e" }} />
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.35)" }}>
                인증 결과
              </span>
            </div>

            {/* 일치율 시각화 */}
            <div className="mb-4">
              <div className="mb-1.5 flex justify-between">
                <span className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>얼굴 일치율</span>
                <span className="text-lg font-black" style={{ color: "#4ade80" }}>{finalSimilarity}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
                <div className="h-full rounded-full"
                  style={{
                    width: `${finalSimilarity}%`,
                    background: "linear-gradient(90deg, #16a34a, #22c55e, #4ade80)",
                    boxShadow: "0 0 10px rgba(34,197,94,0.5)",
                  }} />
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {[
                { label: "인증 시각", value: authTime },
                { label: "인증된 사용자", value: finalName },
                { label: "기준 일치율", value: `${MIN_SIMILARITY}% 이상` },
                { label: "최종 일치율", value: `${finalSimilarity}%` },
              ].map((item) => (
                <div key={item.label} className="flex justify-between">
                  <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>{item.label}</span>
                  <span className="text-sm font-semibold" style={{ color: "#4ade80" }}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex w-full flex-col gap-3">
            <Link href="/" className="block">
              <button className="w-full rounded-2xl py-4 text-base font-semibold text-white"
                style={{ background: "linear-gradient(135deg, #16a34a, #15803d)", boxShadow: "0 4px 24px rgba(34,197,94,0.3)" }}>
                서비스 이용하기
              </button>
            </Link>
            <button onClick={reset} className="btn-secondary w-full rounded-2xl py-4 text-sm font-semibold" style={{ color: "rgba(255,255,255,0.4)" }}>
              처음으로
            </button>
          </div>
        </section>
      )}

      {/* ── 인증 실패 ── */}
      {step === "fail" && (
        <section className="z-10 mt-8 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          <div className="flex h-36 w-36 items-center justify-center rounded-full"
            style={{ background: "rgba(239,68,68,0.1)", border: "1.5px solid rgba(239,68,68,0.5)" }}>
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" fill="rgba(239,68,68,0.15)"/>
              <path d="M15 9l-6 6M9 9l6 6" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round"/>
            </svg>
          </div>
          <div className="text-center">
            <h2 className="text-2xl font-bold" style={{ color: "#e8eaf6" }}>인증 실패</h2>
            <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.45)" }}>얼굴을 인식하지 못했습니다</p>
          </div>
          <div className="flex w-full flex-col gap-3">
            <button onClick={reset} className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white">다시 시도</button>
            <Link href="/register" className="block">
              <button className="btn-secondary w-full rounded-2xl py-4 text-base font-semibold" style={{ color: "rgba(255,255,255,0.4)" }}>
                얼굴 재등록
              </button>
            </Link>
          </div>
        </section>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </main>
  );
}
