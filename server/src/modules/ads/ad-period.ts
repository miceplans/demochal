import { BadRequestException } from '@nestjs/common';

export function adToday(now = new Date()) {
  return new Date(new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10));
}

/** 판매하는 광고 기간과 일수(시작일 포함). */
export const AD_PERIOD_DAYS = { day: 1, week: 7, month: 30 } as const;
/** SNS 홍보 옵션(인스타그램·페이스북 1회 업로드) 가격. 화면(front AdPlacementPreview.logic.ts)과 맞춘다. */
export const SNS_PROMOTION_PRICE = 300_000;
/** 블로그 홍보 옵션 가격. 화면과 맞춘다. */
export const BLOG_PROMOTION_PRICE = 100_000;
export type AdPeriodUnit = keyof typeof AD_PERIOD_DAYS;

/** 시작일과 기간 상품으로 종료일(포함, YYYY-MM-DD)을 구한다. */
export function adPeriodEnd(start: string, period: AdPeriodUnit) {
  const end = new Date(start.slice(0, 10));
  end.setUTCDate(end.getUTCDate() + AD_PERIOD_DAYS[period] - 1);
  if (!Number.isFinite(end.getTime())) {
    throw new BadRequestException('오늘 이후의 올바른 광고 기간을 선택해 주세요.');
  }
  return end.toISOString().slice(0, 10);
}

export function adPeriod(start: string, end: string) {
  const startDate = new Date(start.slice(0, 10));
  const endDate = new Date(end.slice(0, 10));
  if (
    ![startDate, endDate].every((date) => Number.isFinite(date.getTime())) ||
    startDate.toISOString().slice(0, 10) !== start.slice(0, 10) ||
    endDate.toISOString().slice(0, 10) !== end.slice(0, 10) ||
    startDate < adToday() ||
    endDate < startDate
  ) {
    throw new BadRequestException('오늘 이후의 올바른 광고 기간을 선택해 주세요.');
  }
  return { startDate, endDate };
}
