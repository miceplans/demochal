import { generated } from '@semochal/api-client';
import type { MetadataRoute } from 'next';

import { CHALLENGE_THEMES, themeHref } from '@/components/categories/challenge-themes';
import { PASS_RATE_HREF } from '@/components/contests/explore-queries';
import { contestHref } from '@/components/contests/contest-links';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';
import { configureServerApi } from '@/lib/server-api';

const ORIGIN = SITE_ORIGIN || DEFAULT_SITE_ORIGIN;

const SIZE = 100;
const MAX = 49999;

function xml(root: 'urlset' | 'sitemapindex', body: string) {
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</${root}>`,
    {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=60',
      },
    },
  );
}
function loc(url: string) {
  return `<loc>${encodeURI(url).replaceAll('&', '&amp;')}</loc>`;
}
function urls(entries: MetadataRoute.Sitemap) {
  return xml(
    'urlset',
    entries
      .map(({ url, lastModified }) => {
        const date = lastModified ? new Date(lastModified) : null;
        const modified =
          date && Number.isFinite(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : '';
        return `<url>${loc(url)}${modified}</url>`;
      })
      .join(''),
  );
}

// 루트 경로에 분할해 사이트맵의 URL 범위를 사이트 전체로 유지한다.
export async function GET(request: Request) {
  const part = new URL(request.url).searchParams.get('part');
  if (part === 'static')
    return urls(
      [
        '/',
        '/explore',
        PASS_RATE_HREF,
        '/teams',
        ...CHALLENGE_THEMES.map(({ slug }) => themeHref(slug)),
      ].map((path) => ({ url: ORIGIN + path })),
    );
  if (part !== null && (!/^[1-9]\d{0,4}$/.test(part) || Number(part) > MAX))
    return new Response(null, { status: 404 });
  try {
    if (!configureServerApi()) throw new Error('Missing API origin');
    const { data } = await generated.listChallenges(
      { page: Number(part ?? 1), limit: part ? SIZE : 1, includeClosed: false },
      { signal: AbortSignal.timeout(5000) },
    );
    if (part === null) {
      const count = Math.ceil(Number(data.total) / SIZE);
      if (data.total == null || !Number.isSafeInteger(count) || count < 0 || count > MAX)
        throw new Error('Invalid sitemap size');
      return xml(
        'sitemapindex',
        Array.from(
          { length: count + 1 },
          (_, i) => `<sitemap>${loc(`${ORIGIN}/sitemap.xml?part=${i || 'static'}`)}</sitemap>`,
        ).join(''),
      );
    }
    const entries: MetadataRoute.Sitemap = [];
    for (const item of data.items ?? []) {
      if (item.status !== 'published' || item.visibility === 'private') continue;
      const path = contestHref(item.id, item.publicNo);
      if (path.startsWith('/contests/'))
        entries.push({ url: ORIGIN + path, lastModified: item.updatedAt ?? item.createdAt });
    }
    return entries.length ? urls(entries) : new Response(null, { status: 404 });
  } catch {
    return new Response(null, {
      status: 503,
      headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
    });
  }
}
