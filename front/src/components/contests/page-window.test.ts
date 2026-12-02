import { describe, expect, it } from 'vitest';
import { pageWindow } from './page-window';

describe('pageWindow', () => {
  it('returns nothing when there are no pages', () => {
    expect(pageWindow(1, 0)).toEqual([]);
    expect(pageWindow(1, -3)).toEqual([]);
  });

  it('shows every page when total pages fit within the limit', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows at most 5 buttons when there are more pages', () => {
    const window = pageWindow(1, 86);
    expect(window).toHaveLength(5);
    expect(window[0]).toBe(1);
    expect(window.at(-1)).toBe(5);
  });

  it('keeps the first page visible at the lower bound', () => {
    expect(pageWindow(1, 86)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(3, 86)).toEqual([1, 2, 3, 4, 5]);
  });

  it('slides the window around the current page in the middle', () => {
    expect(pageWindow(7, 86)).toEqual([5, 6, 7, 8, 9]);
    expect(pageWindow(43, 86)).toEqual([41, 42, 43, 44, 45]);
    // Issue #1229 인수 조건의 기준값.
    expect(pageWindow(5, 10)).toEqual([3, 4, 5, 6, 7]);
    expect(pageWindow(10, 10)).toEqual([6, 7, 8, 9, 10]);
  });

  it('keeps the last page visible at the upper bound', () => {
    expect(pageWindow(86, 86)).toEqual([82, 83, 84, 85, 86]);
    expect(pageWindow(84, 86)).toEqual([82, 83, 84, 85, 86]);
  });

  it('defends against out-of-range current page values', () => {
    expect(pageWindow(0, 86)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(999, 86)).toEqual([82, 83, 84, 85, 86]);
  });

  it('shrinks nothing below the limit at the exact boundary of total pages', () => {
    expect(pageWindow(1, 6)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(6, 6)).toEqual([2, 3, 4, 5, 6]);
  });
});
