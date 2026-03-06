"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import FaceCamera, { FaceResult } from "../components/FaceCamera";
import { registerFaceUser } from "../lib/supabase";

type Step = "guide" | "scanning" | "uploading" | "complete" | "error";

// 얼굴이 이 시간(ms) 이상 연속 감지되면 descriptor 캡처
const CAPTURE_HOLD_MS = 3000;

export default function RegisterPage() {
  const [step, setStep] = useState<Step>("guide");
  const [userName, setUserName] = useState("");
  const [nameError, setNameError] = useState("");
  const [progress, setProgress] = useState(0);
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [registeredAt, setRegisteredAt] = useState("");
  const [finalScore, setFinalScore] = useState(0);
  const [finalLandmarks, setFinalLandmarks] = useState(0);

  const detectedSinceRef = useRef<number | null>(null);
  const lastResultRef = useRef<FaceResult | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRef = useRef(false);

  const handleDetection = useCallback((result: FaceResult) => {
    lastResultRef.current = result;
    if (result.count > 0 && result.score > 0.5 && result.descriptor) {
      if (detectedSinceRef.current === null) {
        detectedSinceRef.current = Date.now();
      }
    } else {
      detectedSinceRef.current = null;
    }
  }, []);

  // 스캔 진행률 및 자동 캡처
  useEffect(() => {
    if (step !== "scanning" || completedRef.current) return;

    intervalRef.current = setInterval(() => {
      if (detectedSinceRef.current !== null) {
        const elapsed = Date.now() - detectedSinceRef.current;
        const pct = Math.min(100, Math.round((elapsed / CAPTURE_HOLD_MS) * 100));
        setProgress(pct);

        if (pct >= 100 && !completedRef.current) {
          completedRef.current = true;
          clearInterval(intervalRef.current!);

          const last = lastResultRef.current;
          if (last?.descriptor) {
            setCapturedDescriptor(last.descriptor);
            setFinalScore(Math.round(last.score * 100));
            setFinalLandmarks(last.landmarks);
            // descriptor 캡처 후 Supabase에 저장
            setStep("uploading");
          }
        }
      } else {
        setProgress((prev) => Math.max(0, prev - 3));
      }
    }, 100);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [step]);

  // uploading 단계: Supabase 저장
  useEffect(() => {
    if (step !== "uploading" || !capturedDescriptor) return;

    (async () => {
      const { error } = await registerFaceUser(userName.trim(), capturedDescriptor);
      if (error) {
        setErrorMsg(error);
        setStep("error");
      } else {
        setRegisteredAt(
          new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        );
        setStep("complete");
      }
    })();
  }, [step, capturedDescriptor, userName]);

  const startScan = () => {
    if (!userName.trim()) {
      setNameError("이름을 입력해 주세요");
      return;
    }
    setNameError("");
    completedRef.current = false;
    detectedSinceRef.current = null;
    setProgress(0);
    setStep("scanning");
  };

  const stepIndex = step === "guide" ? 0 : step === "scanning" || step === "uploading" ? 1 : 2;

  return (
    <main
      className="relative flex min-h-screen flex-col items-center overflow-hidden px-5 py-12"
      style={{ background: "linear-gradient(160deg, #0a0f1e 0%, #0d1528 60%, #0a1020 100%)" }}
    >
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full opacity-15"
        style={{ background: "radial-gradient(circle, #6366f1 0%, transparent 70%)" }} />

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
            <h1 className="text-base font-semibold" style={{ color: "#e8eaf6" }}>얼굴 등록</h1>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>생체 데이터 등록</p>
          </div>
        </div>
      </header>

      {/* 스텝 인디케이터 */}
      <div className="z-10 mt-6 flex w-full max-w-sm items-center gap-2">
        {[0, 1, 2].map((s) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-all duration-300"
              style={{
                background:
                  s < stepIndex ? "rgba(99,102,241,0.35)"
                  : s === stepIndex && step !== "complete" ? "linear-gradient(135deg, #6366f1, #4f46e5)"
                  : s === 2 && step === "complete" ? "linear-gradient(135deg, #22c55e, #16a34a)"
                  : "rgba(255,255,255,0.08)",
                color: "white",
              }}>
              {s < stepIndex ? "✓" : s + 1}
            </div>
            {s < 2 && <div className="h-px flex-1" style={{ background: "rgba(255,255,255,0.1)" }} />}
          </div>
        ))}
      </div>
      <div className="z-10 mt-1.5 flex w-full max-w-sm justify-between">
        {["정보 입력", "얼굴 스캔", "완료"].map((l) => (
          <span key={l} className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>{l}</span>
        ))}
      </div>

      {/* ── 가이드 & 이름 입력 단계 ── */}
      {step === "guide" && (
        <section className="z-10 mt-6 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          {/* 이름 입력 */}
          <div className="w-full">
            <label className="mb-2 block text-sm font-medium" style={{ color: "#a5b4fc" }}>
              이름 입력
            </label>
            <div className="relative">
              <input
                type="text"
                value={userName}
                onChange={(e) => { setUserName(e.target.value); setNameError(""); }}
                placeholder="홍길동"
                maxLength={20}
                className="w-full rounded-2xl px-4 py-3.5 text-sm outline-none transition-all"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: nameError ? "1.5px solid rgba(239,68,68,0.6)" : "1.5px solid rgba(99,102,241,0.35)",
                  color: "#e8eaf6",
                  caretColor: "#6366f1",
                }}
                onFocus={(e) => (e.target.style.borderColor = "#6366f1")}
                onBlur={(e) => (e.target.style.borderColor = nameError ? "rgba(239,68,68,0.6)" : "rgba(99,102,241,0.35)")}
              />
              {userName && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full"
                  style={{ background: "rgba(99,102,241,0.2)" }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round"/>
                    <circle cx="12" cy="7" r="4" stroke="#a5b4fc" strokeWidth="2"/>
                  </svg>
                </div>
              )}
            </div>
            {nameError && (
              <p className="mt-1.5 text-xs" style={{ color: "#f87171" }}>{nameError}</p>
            )}
          </div>

          {/* 가이드 일러스트 */}
          <div className="relative flex h-52 w-full items-center justify-center rounded-2xl"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
            {["top-3 left-3 border-t-2 border-l-2", "top-3 right-3 border-t-2 border-r-2",
              "bottom-3 left-3 border-b-2 border-l-2", "bottom-3 right-3 border-b-2 border-r-2"].map((cls, i) => (
              <div key={i} className={`absolute h-7 w-7 ${cls}`} style={{ borderColor: "#6366f1" }} />
            ))}
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-28 w-24 items-center justify-center rounded-full"
                style={{ border: "1.5px dashed rgba(99,102,241,0.35)" }}>
                <svg width="52" height="64" viewBox="0 0 100 110" fill="none" opacity="0.3">
                  <ellipse cx="50" cy="48" rx="32" ry="38" stroke="#a5b4fc" strokeWidth="1.5"/>
                  <circle cx="37" cy="42" r="5" stroke="#a5b4fc" strokeWidth="1"/>
                  <circle cx="63" cy="42" r="5" stroke="#a5b4fc" strokeWidth="1"/>
                  <path d="M38 64 Q50 72 62 64" stroke="#a5b4fc" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                </svg>
              </div>
              <p className="text-xs" style={{ color: "rgba(165,180,252,0.5)" }}>3초간 얼굴 유지 시 자동 등록</p>
            </div>
          </div>

          {/* 안내 */}
          <div className="card-glass w-full rounded-2xl p-4">
            <div className="flex flex-col gap-2">
              {[
                { icon: "💡", text: "밝은 조명 아래에서 진행하세요" },
                { icon: "😐", text: "정면을 바라보고 표정을 유지하세요" },
                { icon: "🔒", text: "얼굴 특징값은 암호화되어 저장됩니다" },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-2.5">
                  <span className="text-sm">{item.icon}</span>
                  <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          <button onClick={startScan} className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white">
            스캔 시작
          </button>
        </section>
      )}

      {/* ── 스캔 단계 ── */}
      {(step === "scanning" || step === "uploading") && (
        <section className="z-10 mt-5 flex w-full max-w-sm flex-1 flex-col items-center gap-4 animate-fade-in-up">
          <div className="w-full rounded-2xl px-4 py-2.5 flex items-center gap-2"
            style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round"/>
              <circle cx="12" cy="7" r="4" stroke="#a5b4fc" strokeWidth="2"/>
            </svg>
            <span className="text-sm font-medium" style={{ color: "#a5b4fc" }}>{userName}</span>
            <span className="ml-auto text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>등록 중</span>
          </div>

          {step === "scanning" && (
            <FaceCamera width={280} height={280} extractDescriptor onDetection={handleDetection} />
          )}

          {/* 업로드 중 */}
          {step === "uploading" && (
            <div className="flex h-[280px] w-[280px] flex-col items-center justify-center gap-4 rounded-2xl"
              style={{ background: "rgba(99,102,241,0.08)", border: "1.5px solid rgba(99,102,241,0.3)" }}>
              <div className="h-10 w-10 rounded-full border-2 border-transparent"
                style={{ borderTopColor: "#6366f1", borderRightColor: "#818cf8", animation: "spin 0.8s linear infinite" }} />
              <p className="text-sm font-medium" style={{ color: "#a5b4fc" }}>Supabase 저장 중...</p>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>특징점 {finalLandmarks}개 · 신뢰도 {finalScore}%</p>
            </div>
          )}

          {/* 진행률 바 */}
          <div className="w-full">
            <div className="mb-1.5 flex justify-between">
              <span className="text-sm font-medium" style={{ color: "#a5b4fc" }}>
                {step === "uploading" ? "데이터 암호화 저장 중..."
                  : progress === 0 ? "얼굴을 카메라에 비춰주세요"
                  : progress < 100 ? "3초간 유지해 주세요"
                  : "캡처 완료!"}
              </span>
              <span className="text-sm font-bold" style={{ color: "#6366f1" }}>{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
              <div className="h-full rounded-full transition-all duration-100"
                style={{
                  width: `${step === "uploading" ? 100 : progress}%`,
                  background: "linear-gradient(90deg, #6366f1, #818cf8, #a5b4fc)",
                  boxShadow: "0 0 10px rgba(99,102,241,0.6)",
                }} />
            </div>
          </div>

          {/* 실시간 데이터 */}
          {step === "scanning" && lastResultRef.current && lastResultRef.current.count > 0 && (
            <div className="card-glass w-full rounded-xl p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.3)" }}>
                실시간 분석
              </p>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { label: "신뢰도", value: `${Math.round((lastResultRef.current?.score ?? 0) * 100)}%` },
                  { label: "특징점", value: `${lastResultRef.current?.landmarks ?? 0}개` },
                  { label: "벡터 차원", value: "128" },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-sm font-bold" style={{ color: "#a5b4fc" }}>{item.value}</p>
                    <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === "scanning" && (
            <button onClick={() => { setStep("guide"); setProgress(0); }}
              className="btn-secondary w-full rounded-2xl py-3 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>
              취소
            </button>
          )}
        </section>
      )}

      {/* ── 에러 ── */}
      {step === "error" && (
        <section className="z-10 mt-10 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          <div className="flex h-24 w-24 items-center justify-center rounded-full"
            style={{ background: "rgba(239,68,68,0.1)", border: "1.5px solid rgba(239,68,68,0.4)" }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="#ef4444" strokeWidth="1.5"/>
              <path d="M12 8v4M12 16h.01" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold" style={{ color: "#e8eaf6" }}>저장 실패</h2>
            <p className="mt-1.5 text-xs px-4" style={{ color: "rgba(255,255,255,0.4)" }}>{errorMsg}</p>
          </div>
          <div className="card-glass w-full rounded-2xl p-4">
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>
              .env.local 파일에 Supabase URL과 Anon Key가 올바르게 설정되어 있는지 확인하세요.
            </p>
          </div>
          <button onClick={() => { setStep("guide"); setProgress(0); setCapturedDescriptor(null); }}
            className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white">
            다시 시도
          </button>
        </section>
      )}

      {/* ── 완료 단계 ── */}
      {step === "complete" && (
        <section className="z-10 mt-6 flex w-full max-w-sm flex-1 flex-col items-center gap-5 animate-fade-in-up">
          <div className="relative flex h-28 w-28 items-center justify-center rounded-full"
            style={{ background: "rgba(34,197,94,0.1)", border: "1.5px solid rgba(34,197,94,0.4)" }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
              <path d="M9 12l2 2 4-4" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="12" cy="12" r="9" stroke="#22c55e" strokeWidth="1.5"/>
            </svg>
          </div>

          <div className="text-center">
            <h2 className="text-xl font-bold" style={{ color: "#e8eaf6" }}>등록 완료!</h2>
            <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.45)" }}>
              <span style={{ color: "#a5b4fc" }}>{userName}</span>님의 얼굴이 등록되었습니다
            </p>
          </div>

          {/* 저장 요약 */}
          <div className="card-glass w-full rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2">
              <div className="h-2 w-2 rounded-full" style={{ background: "#22c55e" }} />
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.35)" }}>
                저장 정보 (Supabase)
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              {[
                { label: "등록 시각", value: registeredAt },
                { label: "사용자 이름", value: userName },
                { label: "특징점 수", value: `${finalLandmarks}개` },
                { label: "특징 벡터", value: "128차원 Float32" },
                { label: "암호화", value: "AES-256 · TLS" },
              ].map((item) => (
                <div key={item.label} className="flex justify-between">
                  <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>{item.label}</span>
                  <span className="text-sm font-semibold" style={{ color: "#a5b4fc" }}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex w-full flex-col gap-3">
            <Link href="/auth" className="block">
              <button className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white">
                인증 시작하기
              </button>
            </Link>
            <Link href="/" className="block">
              <button className="btn-secondary w-full rounded-2xl py-4 text-sm font-semibold" style={{ color: "rgba(255,255,255,0.4)" }}>
                홈으로
              </button>
            </Link>
          </div>
        </section>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </main>
  );
}
