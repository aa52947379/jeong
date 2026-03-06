import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 정적 HTML/JS/CSS 파일로 빌드 (Electron .exe 패키징용)
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,

  // Turbopack 사용 시 빈 설정으로 경고 억제
  turbopack: {},
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // face-api.js / TensorFlow.js 가 참조하는 Node.js 빌트인 모듈 무력화
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        os: false,
      };
    }
    return config;
  },
};

export default nextConfig;
