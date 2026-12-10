import { SITE_DESCRIPTION, SITE_FEED_TYPES } from './seo';

/** RSS 피드 제목·경로 — seo.ts의 SITE_FEED_TYPES(<link rel="alternate">)와 같은 값. */
export const RSS_TITLE = SITE_FEED_TYPES['application/rss+xml'][0]!.title;
export const RSS_PATH = SITE_FEED_TYPES['application/rss+xml'][0]!.url;
const DESCRIPTION_MAX = 300;

/** 피드에 필요한 공모전 필드(generated Challenge의 부분집합). */
export type RssChallenge = {
  id: string;
  publicNo?: number;
  title: string;
  summary?: string | null;
  description?: string;
  category?: string;
  createdAt?: string;
  updatedAt?: string;
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** 본문(HTML/마크다운 섞임)에서 태그·연속 공백을 걷어내고 요약 길이로 자른다. */
export function plainSummary(challenge: Pick<RssChallenge, 'summary' | 'description'>): string {
  const raw = challenge.summary?.trim() || challenge.description || '';
  const text = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > DESCRIPTION_MAX ? `${text.slice(0, DESCRIPTION_MAX - 1)}…` : text;
}

/**
 * 공개 공모전 목록을 RSS 2.0 문서로 만든다. 네이버 서치어드바이저 "RSS 제출"이 이 피드로 새 공고를 빠르게 수집한다.
 * https://searchadvisor.naver.com/guide/request-feed
 */
export function buildRss(origin: string, challenges: RssChallenge[], now = new Date()): string {
  const items = challenges
    .map((challenge) => {
      const link = `${origin}/contests/${challenge.publicNo ?? challenge.id}`;
      // guid는 주소가 바뀌어도 같은 글로 인식되게 처음부터 쓰던 UUID 주소를 유지한다(접속하면 새 주소로 이동).
      const guid = `${origin}/contests/${challenge.id}`;
      const published = challenge.createdAt ?? challenge.updatedAt;
      return [
        '<item>',
        `<title>${escapeXml(challenge.title)}</title>`,
        `<link>${escapeXml(link)}</link>`,
        `<guid isPermaLink="true">${escapeXml(guid)}</guid>`,
        `<description>${escapeXml(plainSummary(challenge))}</description>`,
        challenge.category ? `<category>${escapeXml(challenge.category)}</category>` : '',
        published ? `<pubDate>${new Date(published).toUTCString()}</pubDate>` : '',
        '</item>',
      ]
        .filter(Boolean)
        .join('');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${escapeXml(RSS_TITLE)}</title>`,
    `<link>${escapeXml(`${origin}/`)}</link>`,
    `<description>${escapeXml(SITE_DESCRIPTION)}</description>`,
    '<language>ko</language>',
    `<lastBuildDate>${now.toUTCString()}</lastBuildDate>`,
    `<atom:link href="${escapeXml(`${origin}${RSS_PATH}`)}" rel="self" type="application/rss+xml"/>`,
    items,
    '</channel>',
    '</rss>',
  ].join('\n');
}
