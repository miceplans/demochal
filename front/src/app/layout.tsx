import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { JsonLd } from '@/lib/JsonLd';
import {
  SITE_DESCRIPTION,
  SITE_FEED_TYPES,
  SITE_NAME,
  SITE_OG_IMAGE,
  SITE_OPEN_GRAPH,
  SITE_TITLE,
} from '@/lib/seo';
import { Providers } from './providers';
import '../styles/tokens.css';
import './globals.css';

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;
const DEFAULT_NAVER_SITE_VERIFICATION = '79e6b66b6e1e3f5cf5282ed01b9f4d153bb78e5c';

// Search Console / 네이버 서치어드바이저 소유 확인 토큰.
// NAVER_SITE_VERIFICATION 환경 변수로 코드 수정 없이 재설정할 수 있고, 미설정 시 기존 토큰을 유지한다.
export function buildVerification(
  env: Record<string, string | undefined> = process.env,
): Metadata['verification'] {
  const naver = env.NAVER_SITE_VERIFICATION?.trim() || DEFAULT_NAVER_SITE_VERIFICATION;
  return {
    google: env.GOOGLE_SITE_VERIFICATION,
    other: naver ? { 'naver-site-verification': naver } : undefined,
  };
}

export const metadata: Metadata = {
  metadataBase: new URL(ORIGIN),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // canonical을 따로 정하지 않는 페이지도 RSS 피드를 발견하게 한다.
  alternates: { types: SITE_FEED_TYPES },
  openGraph: SITE_OPEN_GRAPH,
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: SITE_OG_IMAGE,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  verification: buildVerification(),
};

const siteJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${ORIGIN}/#website`,
      url: ORIGIN,
      name: SITE_NAME,
      alternateName: ['세모챌 공모전', '공모전 사이트 세모챌', 'semochall'],
      description: SITE_DESCRIPTION,
      inLanguage: 'ko-KR',
      publisher: { '@id': `${ORIGIN}/#organization` },
      // 사이트 내 검색(/explore?q=) — 검색 결과의 사이트링크 검색창 후보로 쓰인다.
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${ORIGIN}/explore?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'Organization',
      '@id': `${ORIGIN}/#organization`,
      name: SITE_NAME,
      url: ORIGIN,
      logo: `${ORIGIN}/assets/SEMO-header.png`,
      sameAs: ['https://www.instagram.com/miceplans/'],
    },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <JsonLd data={siteJsonLd} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
