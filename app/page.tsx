"use client";

import Link from "next/link";

export default function Home() {
  return (
    <main
      className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden px-6 py-12"
      style={{ background: "linear-gradient(160deg, #0a0f1e 0%, #0d1528 60%, #0a1020 100%)" }}
    >
      {/* 배경 그라디언트 orb */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full opacity-20"
        style={{ background: "radial-gradient(circle, #6366f1 0%, transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute bottom-0 right-0 h-64 w-64 rounded-full opacity-10"
        style={{ background: "radial-gradient(circle, #818cf8 0%, transparent 70%)" }}
      />

      {/* 상단 헤더 */}
      <header className="animate-fade-in-up z-10 w-full max-w-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ background: "linear-gradient(135deg, #6366f1, #4f46e5)" }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z" fill="white"/>
              </svg>
            </div>
            <span className="text-sm font-semibold" style={{ color: "#a5b4fc" }}>FaceAuth</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="glow-dot h-2 w-2 rounded-full" style={{ background: "#22c55e" }} />
            <span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>보안 연결됨</span>
          </div>
        </div>
      </header>

      {/* 중앙 영역 */}
      <section className="z-10 flex w-full max-w-sm flex-col items-center gap-8">
        {/* 얼굴 아이콘 */}
        <div className="animate-fade-in-up-delay-1 flex flex-col items-center gap-4">
          <div className="pulse-ring relative flex h-28 w-28 items-center justify-center rounded-full"
            style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.2), rgba(79,70,229,0.1))", border: "1.5px solid rgba(99,102,241,0.4)" }}
          >
            <svg width="52" height="52" viewBox="0 0 64 64" fill="none">
              {/* 얼굴 외곽 */}
              <ellipse cx="32" cy="30" rx="18" ry="20" stroke="#818cf8" strokeWidth="1.5" strokeDasharray="4 3" />
              {/* 눈 */}
              <circle cx="25" cy="26" r="2.5" fill="#6366f1" />
              <circle cx="39" cy="26" r="2.5" fill="#6366f1" />
              {/* 스캔 포인트 */}
              <circle cx="25" cy="26" r="4" stroke="#a5b4fc" strokeWidth="0.8" opacity="0.6" />
              <circle cx="39" cy="26" r="4" stroke="#a5b4fc" strokeWidth="0.8" opacity="0.6" />
              {/* 코 */}
              <ellipse cx="32" cy="33" rx="2" ry="1.5" fill="rgba(165,180,252,0.4)" />
              {/* 입 */}
              <path d="M26 39 Q32 43 38 39" stroke="#818cf8" strokeWidth="1.5" strokeLinecap="round" fill="none" />
              {/* 모서리 마커 */}
              <path d="M8 20 L8 12 L16 12" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M56 20 L56 12 L48 12" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 44 L8 52 L16 52" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M56 44 L56 52 L48 52" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight" style={{ color: "#e8eaf6" }}>
              얼굴 인증 시스템
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.45)" }}>
              AI 기반 생체인증으로<br />더 안전하게 로그인하세요
            </p>
          </div>
        </div>

        {/* 보안 레벨 카드 */}
        <div className="animate-fade-in-up-delay-2 card-glass w-full rounded-2xl px-5 py-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.4)" }}>보안 등급</span>
            <span className="shimmer-text text-xs font-bold">최고 등급 (AAA)</span>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-1.5 flex-1 rounded-full"
                style={{
                  background: i <= 4
                    ? "linear-gradient(90deg, #6366f1, #818cf8)"
                    : "rgba(255,255,255,0.1)",
                }}
              />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {[
              { label: "정확도", value: "99.9%" },
              { label: "처리 속도", value: "< 0.5s" },
              { label: "위조 방지", value: "3D 감지" },
            ].map((item) => (
              <div key={item.label} className="text-center">
                <p className="text-sm font-semibold" style={{ color: "#a5b4fc" }}>{item.value}</p>
                <p className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 하단 버튼 영역 */}
      <section className="z-10 flex w-full max-w-sm flex-col gap-3">
        <div className="animate-fade-in-up-delay-3">
          <Link href="/register" className="block">
            <button className="btn-primary w-full rounded-2xl py-4 text-base font-semibold text-white">
              <div className="flex items-center justify-center gap-2.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" fill="white" opacity="0.9"/>
                  <circle cx="19" cy="8" r="3" fill="white" opacity="0.9"/>
                  <path d="M19 6.5v3M17.5 8h3" stroke="#4f46e5" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                얼굴 등록
              </div>
            </button>
          </Link>
        </div>

        <div className="animate-fade-in-up-delay-4">
          <Link href="/auth" className="block">
            <button className="btn-secondary w-full rounded-2xl py-4 text-base font-semibold" style={{ color: "#a5b4fc" }}>
              <div className="flex items-center justify-center gap-2.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" stroke="#a5b4fc" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="M9 12l2 2 4-4" stroke="#a5b4fc" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                인증 시작
              </div>
            </button>
          </Link>
        </div>

        <p className="animate-fade-in-up-delay-4 mt-1 text-center text-xs" style={{ color: "rgba(255,255,255,0.25)" }}>
          생체정보는 기기에서만 처리되며 외부로 전송되지 않습니다
        </p>
      </section>
    </main>
  );
}
