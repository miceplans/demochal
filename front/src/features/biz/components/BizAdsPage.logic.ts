import { generated } from '@semochal/api-client';
import { apiErrorMessage } from '@/lib/api-error';
import type { AdContest } from '@/components/ads/AdContestList';
import { AD_PERIODS, type AdPeriodUnit } from '@/components/ads/AdPlacementPreview.logic';
import type { AdPlacement, AdProductPlacement } from '@/components/ads/AdPlacementPreview';

type Ad = Awaited<ReturnType<typeof generated.listMyAds>>['data'][number];
type AdProduct = Awaited<ReturnType<typeof generated.listAdProducts>>['data'][number];

type AdsScreen = 'manage' | 'products' | 'complete';
type SelectedAd = {
  placement: AdProductPlacement;
  name: string;
  landingUrl?: string;
  product: AdProduct;
  /** 공모전 카드 상품(recommend·explore)이 노출할 공모전. 이미지 배너 상품은 없다. */
  contest?: AdContest;
};

function formatSlash(dateKey: string) {
  const [, month, day] = dateKey.split('-');
  return `${Number(month)}/${Number(day)}`;
}

const DAY_MS = 86_400_000;

function dateKeyTime(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const time = Date.UTC(year, month - 1, day);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === dateKey
    ? time
    : Number.NaN;
}

function addDays(dateKey: string, days: number) {
  return new Date(dateKeyTime(dateKey) + days * DAY_MS).toISOString().slice(0, 10);
}

function periodDays(period: AdPeriodUnit) {
  return AD_PERIODS.find(({ value }) => value === period)!.days;
}

/** 기간 상품의 종료일(포함). 서버 adPeriodEnd와 같은 규칙이다. */
function adPeriodEnd(startDate: string, period: AdPeriodUnit) {
  return addDays(startDate, periodDays(period) - 1);
}

// 서버가 남긴 message가 있으면 그대로 보여주고, 없으면 네트워크 오류 구분 후 공통 안내 문구로 대체한다.
function extractErrorMessage(error: unknown): string {
  return apiErrorMessage(
    error,
    '광고 정보를 처리하지 못했습니다. 로그인 및 서버 연결을 확인해 주세요.',
  );
}

type ReservedPeriod = { startDate: string; endDate: string };

function overlapsReserved(
  reservedPeriods: readonly ReservedPeriod[] | undefined,
  startDate: string,
  endDate: string,
) {
  return (reservedPeriods ?? []).some(
    (period) =>
      period.startDate.slice(0, 10) <= endDate && period.endDate.slice(0, 10) >= startDate,
  );
}

/** startDate에 시작하는 기간 상품이 기존 예약과 겹치지 않고 공모전 접수 마감일 안에 끝나는지 확인한다. */
function canStartAd(
  startDate: string,
  period: AdPeriodUnit,
  reservedPeriods: readonly ReservedPeriod[] | undefined,
  lastDate?: string,
) {
  const end = adPeriodEnd(startDate, period);
  return !(lastDate && end > lastDate) && !overlapsReserved(reservedPeriods, startDate, end);
}

/** 기간 상품을 통째로 넣을 수 있는 가장 이른 시작일. 접수 마감일 안에 없으면 null. */
function firstAvailableAdStart(
  reservedPeriods: readonly ReservedPeriod[] | undefined,
  fromDateKey: string,
  period: AdPeriodUnit,
  lastDate?: string,
): string | null {
  let start = fromDateKey;
  for (const reserved of [...(reservedPeriods ?? [])].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  )) {
    if (overlapsReserved([reserved], start, adPeriodEnd(start, period))) {
      start = addDays(reserved.endDate.slice(0, 10), 1);
    }
  }
  return canStartAd(start, period, reservedPeriods, lastDate) ? start : null;
}

function isAdEnded(ad: Ad, todayKey: string) {
  return ad.status === 'ended' || ad.endDate.slice(0, 10) < todayKey;
}

// 결제는 끝났지만 이미지·광고명을 아직 등록하지 않은 광고.
// placement를 알 수 없는 광고(hero·gallery 밖 상품, 상품 목록 로딩 중)는 등록 흐름을 시작할 수
// 없으므로 막다른 길이 되지 않게 '이미지 등록' 대상에서 제외한다.
function adNeedsContent(ad: Ad, placement: AdPlacement | null, todayKey: string) {
  return ad.status === 'active' && !ad.imageUrl && !isAdEnded(ad, todayKey) && placement !== null;
}

function adStatusLabel(ad: Ad, needsContent: boolean, todayKey: string) {
  if (ad.status === 'preparing') return '결제 대기';
  if (needsContent) return '이미지 등록 필요';
  if (isAdEnded(ad, todayKey)) return '종료';
  if (ad.status === 'paused') return '일시 정지';
  if (ad.startDate.slice(0, 10) > todayKey) return '시작 대기';
  return '진행중';
}

export type { Ad, AdProduct, AdsScreen, SelectedAd };
export {
  adPeriodEnd,
  adNeedsContent,
  adStatusLabel,
  canStartAd,
  extractErrorMessage,
  firstAvailableAdStart,
  formatSlash,
  isAdEnded,
};
