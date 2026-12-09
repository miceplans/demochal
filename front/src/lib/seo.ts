import type { Metadata } from 'next';

/** 색인 가치가 없는 페이지(개인·인증·결제·작성 폼 등)용 robots 메타데이터. */
export const noIndexMetadata: Metadata = {
  robots: { index: false, follow: false },
};

export const SITE_NAME = '세모챌';
export const SITE_TITLE = '공모전 사이트 세모챌 - 전국 공모전·대외활동 모아보기';
export const SITE_DESCRIPTION =
  '공모전 사이트 세모챌에서 진행 중인 공모전, 대외활동, 해커톤, 공공데이터 공모전을 한눈에 모아보고 팀원까지 구하세요. 마감임박 공모전과 상금·분야별 공모전 정보를 매일 업데이트합니다.';
/** 메인 페이지 전용 키워드. 다른 페이지에 붙이면 모든 페이지가 같은 키워드를 내세우는 키워드 나열이 된다. */
export const SITE_KEYWORDS = [
  '공모전',
  '공모전 사이트',
  '공모전 모음',
  '공모전 추천',
  '공모전 일정',
  '마감임박 공모전',
  '대학생 공모전',
  '대외활동',
  '해커톤',
  '공모전 팀원 모집',
  '공공데이터 공모전',
  '세모챌',
];

/**
 * 화면에는 숨기고 크롤러·스크린리더에만 노출하는 스타일. 본문이 클라이언트에서 그려지는 랜딩 페이지가
 * 서버 HTML에 페이지 주제(h1)를 담을 때 쓴다.
 */
export const srOnlyStyle = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;

/** 공유 미리보기 기본 이미지(1200x630). 포스터가 있는 공모전 상세는 포스터로 덮어쓴다. */
export const SITE_OG_IMAGE = {
  url: '/assets/og-image.png',
  width: 1200,
  height: 630,
  alt: SITE_NAME,
};

/** 루트 openGraph 기본값 — 페이지 메타데이터는 shallow merge라 openGraph를 덮어쓸 때 이 객체를 펼쳐 쓴다. */
export const SITE_OPEN_GRAPH = {
  type: 'website',
  locale: 'ko_KR',
  siteName: SITE_NAME,
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  images: SITE_OG_IMAGE,
} as const;

/**
 * RSS 피드 자동 발견용 <link rel="alternate">. 페이지 metadata의 alternates는 layout 값을 통째로 덮어쓰므로
 * canonical을 지정하는 곳마다 함께 넣는다. 제목은 lib/rss.ts의 RSS_TITLE과 같다.
 */
export const SITE_FEED_TYPES = {
  'application/rss+xml': [{ url: '/rss.xml', title: `${SITE_NAME} 새 공모전` }],
};

/** 공통 OG/Twitter 필드를 채운 페이지 메타데이터. canonical은 metadataBase 기준 상대 경로. */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
}): Metadata {
  const { title, description, path, keywords } = opts;
  return {
    title,
    description,
    // 페이지 고유 키워드만 싣는다(사이트 공통 키워드는 메인에만).
    keywords: keywords ? [...keywords, SITE_NAME] : undefined,
    alternates: { canonical: path, types: SITE_FEED_TYPES },
    openGraph: { ...SITE_OPEN_GRAPH, title, description, url: path },
    twitter: { card: 'summary_large_image', title, description, images: SITE_OG_IMAGE },
  };
}

/**
 * 약관·정책 페이지 메타데이터. 고유 title/description을 주고 noindex로 빼서
 * 메인과 "공모전 사이트" 키워드를 두고 경쟁하지 않게 한다(링크는 따라가도록 follow 유지).
 */
export function legalPageMetadata(opts: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const { title, description, path } = opts;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...SITE_OPEN_GRAPH, title, description, url: path },
    robots: { index: false, follow: true },
  };
}
