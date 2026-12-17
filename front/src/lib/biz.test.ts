import { describe, expect, it } from 'vitest';
import { isBizHostHeader } from './biz';

describe('business host detection', () => {
  it('treats only the biz subdomain as the business host', () => {
    expect(isBizHostHeader('biz.semochall.com')).toBe(true);
    expect(isBizHostHeader('BIZ.semochall.com:443')).toBe(true);
    expect(isBizHostHeader('bz.semochall.com')).toBe(false);
    expect(isBizHostHeader('www.semochall.com')).toBe(false);
    expect(isBizHostHeader(null)).toBe(false);
  });
});
