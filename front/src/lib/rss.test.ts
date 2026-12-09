import { describe, expect, it } from 'vitest';

import { buildRss, plainSummary, RSS_PATH } from './rss';

describe('buildRss', () => {
  const now = new Date('2026-12-09T00:00:00Z');

  it('공개 공모전을 상세 URL 항목으로 담고 XML 특수문자를 이스케이프한다', () => {
    const xml = buildRss(
      'https://www.semochall.com',
      [
        {
          id: 'abc',
          title: 'AI & 데이터 <공모전>',
          summary: '요약',
          category: '공모전',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      now,
    );
    expect(xml).toContain('<link>https://www.semochall.com/contests/abc</link>');
    expect(xml).toContain('<guid isPermaLink="true">https://www.semochall.com/contests/abc</guid>');
    expect(xml).toContain('<title>AI &amp; 데이터 &lt;공모전&gt;</title>');
    expect(xml).toContain('<pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate>');
    expect(xml).toContain(`href="https://www.semochall.com${RSS_PATH}"`);
  });

  it('공모전이 없어도 유효한 빈 채널을 만든다', () => {
    const xml = buildRss('https://www.semochall.com', [], now);
    expect(xml).toMatch(/^<\?xml/);
    expect(xml).not.toContain('<item>');
    expect(xml).toContain('</channel>');
  });
});

describe('plainSummary', () => {
  it('summary가 없으면 본문에서 태그를 걷어내고 300자로 자른다', () => {
    const text = plainSummary({ description: `<p>${'가'.repeat(400)}</p>` });
    expect(text).not.toContain('<');
    expect(text).toHaveLength(300);
    expect(text.endsWith('…')).toBe(true);
  });
});
