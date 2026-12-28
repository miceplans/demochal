import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { JsonLd } from '@/lib/JsonLd';
import { GET } from './sitemap.xml/route';
import { loadChallenge } from './contests/[id]/load-challenge';
import { generateMetadata } from './explore/page';
import { generateMetadata as teamMetadata } from './teams/page';
import { buildVerification } from './layout';

afterEach(() => vi.unstubAllGlobals());
const id = '12345678-1234-4123-a123-123456789012';
const challenge = {
  id,
  publicNo: 7,
  title: '공모전',
  status: 'published',
  visibility: 'public',
  updatedAt: '2026-01-01T10:00:00+09:00',
};
const read = (suffix = '') => GET(new Request('https://example.org/sitemap.xml' + suffix));
function mockApi(data: unknown) {
  const mock = vi.fn(async () => Response.json(data));
  vi.stubGlobal('fetch', mock);
  return mock;
}

it('lists all sitemap parts past 50k and keeps only canonical public entries', async () => {
  mockApi({
    total: 50001,
    items: [
      challenge,
      { ...challenge, publicNo: 8, status: 'draft' },
      { ...challenge, publicNo: 9, visibility: 'private' },
    ],
  });
  const index = await (await read()).text();
  expect(index).toContain('?part=501</loc>');
  expect(index).not.toContain('?part=502');
  const body = await (await read('?part=1')).text();
  expect(body).toContain('/contests/7</loc><lastmod>2026-01-01T01:00:00.000Z</lastmod>');
  expect(body.match(/<url>/g)).toHaveLength(1);
});
it('distinguishes missing parts from service errors', async () => {
  const mock = mockApi({ items: [], total: 0 });
  expect((await read('?part=-1')).status).toBe(404);
  expect(mock).not.toHaveBeenCalled();
  expect((await read('?part=2')).status).toBe(404);
  mock.mockRejectedValue(new Error('offline'));
  expect((await read()).status).toBe(503);
  expect((await read('?part=static')).status).toBe(200);
});
it('prefetches public archives only', async () => {
  mockApi({ ...challenge, status: 'closed' });
  expect((await loadChallenge('7')).challenge?.title).toBe('공모전');
  mockApi({ ...challenge, status: 'closed', visibility: 'private' });
  expect(await loadChallenge('7')).toEqual({ challenge: null, ref: null, missing: true });
});
it('keeps paginated canonicals distinct and filters out of the index', async () => {
  expect(
    (await teamMetadata({ searchParams: Promise.resolve({ role: 'design' }) })).robots,
  ).toEqual({ index: false, follow: true });
  const meta = (params: Record<string, string>) =>
    generateMetadata({ searchParams: Promise.resolve(params) });
  expect((await meta({ page: '2' })).alternates?.canonical).toBe('/explore?page=2');
  for (const key of ['q', 'category', 'target', 'organizer', 'sort']) {
    const filtered = await meta({ [key]: 'test', page: '2' });
    expect(filtered.robots).toEqual({ index: false, follow: true });
    expect(filtered.alternates?.canonical).toBe('/explore');
  }
});
it('escapes script terminators and configures optional Bing verification', () => {
  const name = '</script><script>alert(0)</script>';
  const html = renderToStaticMarkup(<JsonLd data={{ name }} />);
  expect(html.match(/<script/g)).toHaveLength(1);
  expect(
    JSON.parse(new DOMParser().parseFromString(html, 'text/html').scripts[0].textContent ?? ''),
  ).toEqual({ name });
  expect(buildVerification({ BING_SITE_VERIFICATION: ' example ' })).toMatchObject({
    other: { 'msvalidate.01': 'example' },
  });
});
