import { describe, expect, it } from 'vitest';
import {
  adNeedsContent,
  adPeriodEnd,
  adStatusLabel,
  firstAvailableAdStart,
  isAdEnded,
} from './BizAdsPage.logic';
import type { Ad } from './BizAdsPage.logic';

describe('adPeriodEnd', () => {
  it('시작일을 포함해 하루·7일·30일 뒤 종료일을 구한다', () => {
    expect(adPeriodEnd('2026-12-23', 'day')).toBe('2026-12-23');
    expect(adPeriodEnd('2026-12-23', 'week')).toBe('2026-12-29');
    expect(adPeriodEnd('2026-12-23', 'month')).toBe('2027-01-21');
  });
});

describe('firstAvailableAdStart', () => {
  const reserved = [
    { startDate: '2026-11-16T00:00:00.000Z', endDate: '2026-11-20T00:00:00.000Z' },
    { startDate: '2026-11-10', endDate: '2026-11-11' },
  ];

  it('예약이 없으면 오늘부터 시작한다', () => {
    expect(firstAvailableAdStart(undefined, '2026-11-11', 'month')).toBe('2026-11-11');
  });

  it('기간 전체가 들어가는 빈 구간을 찾는다', () => {
    // 11/12~11/15(4일)는 하루 상품만 들어간다.
    expect(firstAvailableAdStart(reserved, '2026-11-11', 'day')).toBe('2026-11-12');
    expect(firstAvailableAdStart(reserved, '2026-11-11', 'week')).toBe('2026-11-21');
  });

  it('접수 마감일 안에 끝낼 수 없으면 null이다', () => {
    expect(firstAvailableAdStart([], '2026-11-11', 'week', '2026-11-17')).toBe('2026-11-11');
    expect(firstAvailableAdStart([], '2026-11-11', 'week', '2026-11-16')).toBeNull();
  });
});

function ad(overrides: Partial<Ad>): Ad {
  return {
    id: 'ad-1',
    businessId: 'biz-1',
    productId: 'hero',
    title: '광고',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: '2026-11-30T00:00:00.000Z',
    paidAmount: 100_000,
    status: 'active',
    imageUrl: 'https://cdn.example.com/ad.webp',
    ...overrides,
  };
}

describe('isAdEnded', () => {
  it('종료 상태이거나 종료일이 지난 광고를 종료로 본다', () => {
    expect(isAdEnded(ad({ status: 'ended' }), '2026-11-11')).toBe(true);
    expect(isAdEnded(ad({ endDate: '2026-11-10' }), '2026-11-11')).toBe(true);
    expect(isAdEnded(ad({ endDate: '2026-11-11' }), '2026-11-11')).toBe(false);
  });
});

describe('adNeedsContent', () => {
  it('진행 가능한 active 광고에 이미지가 없고 placement를 알 때만 등록 대상이다', () => {
    const noImage = ad({ imageUrl: null });
    expect(adNeedsContent(noImage, 'hero', '2026-11-11')).toBe(true);
    expect(adNeedsContent(noImage, null, '2026-11-11')).toBe(false);
    expect(adNeedsContent(ad({}), 'hero', '2026-11-11')).toBe(false);
    expect(adNeedsContent(ad({ status: 'paused', imageUrl: null }), 'hero', '2026-11-11')).toBe(
      false,
    );
    expect(
      adNeedsContent(ad({ imageUrl: null, endDate: '2026-11-01' }), 'hero', '2026-11-11'),
    ).toBe(false);
  });
});

describe('adStatusLabel', () => {
  it('광고 상태와 기간에 맞는 라벨을 고른다', () => {
    const today = '2026-11-11';
    expect(adStatusLabel(ad({ status: 'preparing' }), false, today)).toBe('결제 대기');
    expect(adStatusLabel(ad({ imageUrl: null }), true, today)).toBe('이미지 등록 필요');
    expect(adStatusLabel(ad({ endDate: '2026-11-10' }), false, today)).toBe('종료');
    expect(adStatusLabel(ad({ status: 'paused' }), false, today)).toBe('일시 정지');
    expect(adStatusLabel(ad({ startDate: '2026-11-12' }), false, today)).toBe('시작 대기');
    expect(adStatusLabel(ad({}), false, today)).toBe('진행중');
  });
});
