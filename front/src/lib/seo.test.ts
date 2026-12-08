import { describe, expect, it } from 'vitest';
import { legalPageMetadata, pageMetadata, SITE_OG_IMAGE, SITE_TITLE } from './seo';

describe('seo metadata helpers', () => {
  it('legal pages get a unique title, canonical and noindex,follow', () => {
    const meta = legalPageMetadata({ title: '이용약관', description: '약관', path: '/terms' });
    expect(meta.title).toBe('이용약관');
    expect(meta.title).not.toBe(SITE_TITLE);
    expect(meta.alternates?.canonical).toBe('/terms');
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it('page keywords stay page-specific instead of repeating site keywords', () => {
    const meta = pageMetadata({
      title: '해커톤',
      description: '설명',
      path: '/contests/1',
      keywords: ['해커톤'],
    });
    expect(meta.keywords).toEqual(['해커톤', '세모챌']);
    expect(meta.keywords).not.toContain('공모전 사이트');
  });

  it('page metadata carries the default share image', () => {
    const meta = pageMetadata({ title: '공모전 찾기', description: '설명', path: '/explore' });
    expect(meta.openGraph?.images).toEqual(SITE_OG_IMAGE);
    expect(meta.twitter?.images).toEqual(SITE_OG_IMAGE);
  });
});
