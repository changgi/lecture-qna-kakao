/** @type {import('next').NextConfig} */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 로컬 체크아웃이 상위 폴더(/workspace)의 package-lock.json 때문에 워크스페이스 루트를 잘못 추론해
  // 빌드 추적이 /workspace 전체를 훑다 메모리 초과로 죽는 것을 막는다.
  outputFileTracingRoot: rootDir,
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ];
  },
};

export default nextConfig;
