import { describe, expect, it, vi } from 'vitest';
import sitemap from './sitemap';
import robots from './robots';
import { buildVerification, metadata } from './layout';

describe('root layout metadata', () => {
  it('uses the default Naver site verification token when the env var is unset', () => {
    expect(metadata.verification?.other).toEqual({
      'naver-site-verification': '79e6b66b6e1e3f5cf5282ed01b9f4d153bb78e5c',
    });
    expect(buildVerification({})).toEqual({
      google: undefined,
      other: { 'naver-site-verification': '79e6b66b6e1e3f5cf5282ed01b9f4d153bb78e5c' },
    });
  });

  it('allows resetting the Naver site verification token via NAVER_SITE_VERIFICATION', () => {
    expect(
      buildVerification({
        NAVER_SITE_VERIFICATION: 'new-naver-token-123',
        GOOGLE_SITE_VERIFICATION: 'google-token',
      }),
    ).toEqual({
      google: 'google-token',
      other: { 'naver-site-verification': 'new-naver-token-123' },
    });
    expect(buildVerification({ NAVER_SITE_VERIFICATION: '   ' })).toEqual({
      google: undefined,
      other: { 'naver-site-verification': '79e6b66b6e1e3f5cf5282ed01b9f4d153bb78e5c' },
    });
  });

  it('serves sitemap and robots entries for search engine crawlers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], nextCursor: null, total: 0 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const entries = await sitemap();
      expect(entries.some((entry) => entry.url.endsWith('/explore'))).toBe(true);
      expect(entries.some((entry) => entry.url.endsWith('/explore/pass-rate'))).toBe(true);
      expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
