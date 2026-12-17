import type { NextConfig } from 'next';

// 로컬호스트 폰백은 개발 전용 — 프로덕션에서 API_PROXY_TARGET이 없으면 조용히 localhost로
// 프록시되지 않게 설정 로드 시점에 실패시킨다.
if (process.env.NODE_ENV === 'production' && !process.env.API_PROXY_TARGET) {
  throw new Error(
    '[next.config] 프로덕션에는 API_PROXY_TARGET(백엔드 API 오리진) 환경 변수가 필수입니다. 예: https://api.semochall.com',
  );
}

const apiProxyTarget = (process.env.API_PROXY_TARGET ?? 'http://localhost:3001').replace(/\/$/, '');

// CSP 허용 목록은 코드베이스에서 실제 로드하는 외부 호스트만 담는다:
// - 토스페이먼츠 SDK: js.tosspayments.com(스크립트), *.tosspayments.com(결제창 연결/iframe)
// - KCP 표준결제창 네이버페이(biz 광고 상품 결제): spay.kcp.co.kr(허브 JS·결제창 iframe),
//   테스트 허브 testspay.kcp.co.kr은 개발 빌드와 테스트 사이트코드(T0000) 환경에서만 허용한다.
//   모바일 결제창은 폼 제출로 *.kcp.co.kr로 이동하고 KCP 네이버페이 인증 중 *.pay.naver.com로 연결된다
// - 구글 폰트(Material Symbols): fonts.googleapis.com(CSS), fonts.gstatic.com(폰트 파일)
// - 구글 지도(기업 프로필 지도): maps.googleapis.com(JS API 스크립트/XHR), www.google.com·maps.google.com(키 없는 embed iframe).
//   타일·마커 이미지는 img-src가 https:로 이미 허용돼 별도 항목이 필요 없다
// - 업로드 이미지(S3/CloudFront): 호스트가 배포 환경(PUBLIC_ASSETS_BASE_URL)마다 달라 img-src만 https: 허용
// - 카카오톡 공유: t1.kakaocdn.net(SDK), kapi.kakao.com(모바일 메시지 검증), sharer.kakao.com(PC 공유창 폼 제출),
//   accounts.kakao.com(공유창이 비로그인 사용자를 보내는 로그인 화면)
// - 소셜 로그인은 서버 경유 리다이렉트라 별도 도메인이 필요 없다
// - 포스터 OCR(tesseract.js)은 외부 CDN 없이 same-origin 자체 호스팅(public/tesseract)을 쓰고,
//   WASM 컴파일만 'wasm-unsafe-eval'로 허용한다
// CSP 문자열 생성을 함수로 분리해 환경별 결과를 테스트할 수 있게 한다.
export function buildContentSecurityPolicy(nodeEnv: string | undefined) {
  const isProduction = nodeEnv === 'production';
  const scriptSrc = ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'"];
  if (!isProduction) {
    // Next 개발 서버(HMR)가 eval을 쓴다 — 프로덕션에는 넣지 않는다.
    scriptSrc.push("'unsafe-eval'");
  }
  // kcpHubUrl()과 같은 조건: 테스트 사이트코드(T0000)면 스테이징의 운영 빌드에서도
  // testspay 허브를 로드하므로 CSP도 맞춰 연다(front/src/lib/kcp.ts).
  if (!isProduction || process.env.NEXT_PUBLIC_KCP_SITE_CD === 'T0000') {
    scriptSrc.push('https://testspay.kcp.co.kr');
  }
  scriptSrc.push(
    'https://js.tosspayments.com',
    'https://spay.kcp.co.kr',
    'https://maps.googleapis.com',
    'https://t1.kakaocdn.net',
  );

  // - 파일 업로드: 브라우저가 서버가 내려준 presigned URL로 S3에 직접 PUT한다(리전은 서버 AWS_REGION과 같다).
  const connectSrc = [
    "'self'",
    'https://*.tosspayments.com',
    'https://*.kcp.co.kr',
    'https://*.pay.naver.com',
    'https://s3.ap-northeast-2.amazonaws.com',
    'https://*.s3.ap-northeast-2.amazonaws.com',
    'https://maps.googleapis.com',
    'https://kapi.kakao.com',
  ];
  if (!isProduction) {
    // docker-compose의 LocalStack(S3_ENDPOINT) — 개발 전용.
    connectSrc.push('http://localhost:4566');
  }
  const publicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (publicApiUrl?.startsWith('http')) {
    connectSrc.push(new URL(publicApiUrl).origin);
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    `connect-src ${connectSrc.join(' ')}`,
    "img-src 'self' data: blob: https:",
    // 이미지 압축(browser-image-compression)이 blob: 워커를 쓴다.
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    'frame-src https://*.tosspayments.com https://*.kcp.co.kr https://*.pay.naver.com https://www.google.com https://maps.google.com',
    "object-src 'none'",
    "base-uri 'self'",
    // 토스·KCP(네이버페이) 결제 SDK가 현재 탭에서 결제 폼을 결제 도메인으로 제출한다.
    "form-action 'self' https://*.tosspayments.com https://*.kcp.co.kr https://*.pay.naver.com https://sharer.kakao.com https://accounts.kakao.com",
  ].join('; ');
}

export const contentSecurityPolicy = buildContentSecurityPolicy(process.env.NODE_ENV);

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async redirects() {
    // 종료한 bz 도메인은 biz로 보낸다. permanent(308)는 POST와 본문을 유지하므로 KCP 모바일 결제
    // Ret_URL(KCP_MOBILE_RETURN_URL)이 아직 bz로 설정돼 있어도 결제 결과가 biz에서 처리된다.
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'bz.semochall.com' }],
        destination: 'https://biz.semochall.com/:path*',
        permanent: true,
      },
      // 목업 데모 상세(가짜 공모전 정보)였던 경로 — 검색엔진에 색인된 주소가 404가 되지 않게 탐색으로 보낸다.
      { source: '/contests/public-data', destination: '/explore', permanent: true },
      { source: '/contests/public-data/teams', destination: '/explore', permanent: true },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiProxyTarget}/:path*`,
      },
    ];
  },
};

export default nextConfig;
