'use client';

import Link from 'next/link';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import styled from '@emotion/styled';
import { DayPicker } from 'react-day-picker';
import { ko } from 'react-day-picker/locale';
import 'react-day-picker/style.css';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { useBizHref } from '@/components/biz/BizShell';
import { PaymentConsentCheck } from '@/components/legal/PaymentConsentCheck';
import {
  AD_PERIODS,
  AD_PROMOTIONS,
  adInfo,
  isContestPlacement,
  PROMOTION_EMAIL,
} from '@/components/ads/AdPlacementPreview.logic';
import { toDateKey } from '@/lib/date';
import { formatSlash } from './BizAdsPage.logic';
import { PopupAction } from './BizAdsPage.styles';
import type { BizAdsController } from './useBizAdsController';

// 광고 계약 신청(결제 유도) 팝업: 기간 선택 달력과 예상 광고비, 계약 신청 액션을 렌더링한다.
export function BizAdsPaymentModal({ controller }: { controller: BizAdsController }) {
  const { paymentOpen, selectedAd } = controller;
  if (!paymentOpen || !selectedAd || typeof document === 'undefined') return null;
  // 팝업이 열릴 때마다 새로 마운트되므로 결제 동의 상태도 매번 초기화된다.
  return <BizAdsPaymentPopup controller={controller} selectedAd={selectedAd} />;
}

function BizAdsPaymentPopup({
  controller,
  selectedAd,
}: {
  controller: BizAdsController;
  selectedAd: NonNullable<BizAdsController['selectedAd']>;
}) {
  const {
    setPaymentOpen,
    paymentAmount,
    paymentPrices,
    paymentPeriod,
    selectPeriod,
    canSelectPeriod,
    promotions,
    setPromotions,
    canStartOn,
    reserved,
    paymentStart,
    paymentEnd,
    calendarViewMonth,
    setCalendarViewMonth,
    handleStartSelect,
    draftContent,
    uploadedImages,
    setNameModalPlacement,
    setContestPickerPlacement,
    submitting,
    submitReservation,
  } = controller;
  const hrefOf = useBizHref();
  // 계약 신청(결제) 전에 주문 내용 확인·결제 동의를 받는다. 팝업을 다시 열면 새로 받는다.
  const [paymentAgreed, setPaymentAgreed] = useState(false);
  const startDate = new Date(`${paymentStart}T00:00:00`);
  const { placement } = selectedAd;
  const placementName = placement === 'gallery' ? selectedAd.name : adInfo[placement].name;
  const contestImage = selectedAd.contest?.thumbnailUrl ?? selectedAd.contest?.posterUrl;
  const draft = draftContent?.placement === placement ? draftContent : null;
  const bannerImage = draft && uploadedImages[draft.placement];
  return createPortal(
    <PaymentBackdrop role="presentation" onMouseDown={() => setPaymentOpen(false)}>
      <PaymentPopup
        role="dialog"
        aria-modal="true"
        aria-labelledby="biz-payment-popup-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="biz-payment-popup-title" style={{ margin: 0, ...textStyle.h1_2 }}>
          광고 계약 신청
        </h2>
        {selectedAd.contest && (
          <TargetRow>
            {contestImage && <ContestThumb src={contestImage} alt="" />}
            <p>{selectedAd.contest.title}</p>
            <PopupAction
              type="button"
              secondary
              onClick={() => {
                setPaymentOpen(false);
                if (isContestPlacement(selectedAd.placement))
                  setContestPickerPlacement(selectedAd.placement);
              }}
            >
              공모전 변경
            </PopupAction>
          </TargetRow>
        )}
        {draft && (
          <TargetRow>
            {bannerImage && <BannerThumb src={bannerImage} alt="" />}
            <p>{draft.title}</p>
            <PopupAction
              type="button"
              secondary
              onClick={() => {
                setPaymentOpen(false);
                setNameModalPlacement(draft.placement);
              }}
            >
              광고 정보 수정
            </PopupAction>
          </TargetRow>
        )}
        <PeriodOptions role="group" aria-label="광고 기간">
          {AD_PERIODS.map(({ value, label, days }) => (
            <PeriodOption
              key={value}
              type="button"
              aria-pressed={paymentPeriod === value}
              disabled={!canSelectPeriod(value)}
              onClick={() => selectPeriod(value)}
            >
              <span>{days > 1 ? `${label}(${days}일)` : label}</span>
              <strong>{paymentPrices?.[value].toLocaleString()}원</strong>
            </PeriodOption>
          ))}
        </PeriodOptions>
        <Columns>
          <section aria-labelledby="biz-payment-start-title">
            <ColumnTitle id="biz-payment-start-title">광고 시작일</ColumnTitle>
            <CalendarDayPicker
              mode="single"
              // 고른 기간 전체가 기존 예약·공모전 접수 마감일과 부딪히지 않는 날만 시작일로 고른다.
              disabled={(date) =>
                toDateKey(date) < toDateKey(new Date()) || !canStartOn(toDateKey(date))
              }
              locale={ko}
              navLayout="around"
              showOutsideDays
              selected={startDate}
              modifiers={{ adPeriod: { from: startDate, to: new Date(`${paymentEnd}T00:00:00`) } }}
              modifiersClassNames={{ adPeriod: 'ad-period' }}
              month={calendarViewMonth}
              onMonthChange={setCalendarViewMonth}
              onSelect={handleStartSelect}
            />
          </section>
          <Summary>
            <SummaryRows>
              <div>
                <dt>광고 위치</dt>
                <dd>{placementName}</dd>
              </div>
              <div>
                <dt>광고 기간</dt>
                <dd>
                  {formatSlash(paymentStart)}~{formatSlash(paymentEnd)}
                </dd>
              </div>
              {AD_PROMOTIONS.filter(({ key }) => promotions[key]).map(({ key, name, price }) => (
                <div key={key}>
                  <dt>{name}</dt>
                  <dd>+{price.toLocaleString()}원</dd>
                </div>
              ))}
              <div>
                <dt>광고비</dt>
                <Amount>{paymentAmount.toLocaleString()}원</Amount>
              </div>
            </SummaryRows>
            <Notice>
              기존 계약 종료일 다음 날부터 신청할 수 있습니다. 기존 계약의 금액과 기간은 유지됩니다.
            </Notice>
            {reserved.map((period, index) => (
              <Notice key={`${period.startDate}-${index}`}>
                예약 불가: {period.startDate.slice(0, 10)} ~ {period.endDate.slice(0, 10)}
              </Notice>
            ))}
            <Links>
              <ProductLink href={hrefOf('/advertising/products')}>상품 설명 &gt;</ProductLink>
              <ProductLink href={hrefOf('/refund-policy')}>환불 정책 &gt;</ProductLink>
            </Links>
          </Summary>
        </Columns>
        <PromotionOptions>
          {AD_PROMOTIONS.map(({ key, label, price, description, material }) => (
            <PromotionOption key={key}>
              <input
                type="checkbox"
                checked={promotions[key]}
                onChange={(event) => setPromotions({ ...promotions, [key]: event.target.checked })}
              />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
                <small>
                  {material} 결제 후 {PROMOTION_EMAIL}으로 보내 주세요.
                </small>
              </span>
              <strong>+{price.toLocaleString()}원</strong>
            </PromotionOption>
          ))}
        </PromotionOptions>
        <PaymentConsentCheck
          checked={paymentAgreed}
          onChange={setPaymentAgreed}
          refundHref={hrefOf('/refund-policy')}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
          <PopupAction type="button" secondary onClick={() => setPaymentOpen(false)}>
            취소
          </PopupAction>
          <PopupAction
            type="button"
            disabled={submitting || !paymentAgreed}
            onClick={submitReservation}
          >
            {submitting ? '신청 중…' : '계약 신청'}
          </PopupAction>
        </div>
      </PaymentPopup>
    </PaymentBackdrop>,
    document.body,
  );
}

const PaymentBackdrop = styled.div({
  position: 'fixed',
  zIndex: 100,
  inset: 0,
  display: 'grid',
  gridTemplateRows: 'minmax(0, 1fr)',
  placeItems: 'center',
  padding: 24,
  background: 'rgba(17, 24, 39, .46)',
});
const PaymentPopup = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  width: 'min(100%, 720px)',
  maxHeight: '100%',
  overflowY: 'auto',
  padding: 30,
  borderRadius: 9,
  background: c.white,
  boxShadow: '0 20px 48px rgba(17, 24, 39, .22)',
});
const TargetRow = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  '& p': { flex: 1, margin: 0, minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' },
  '& button': { flexShrink: 0, padding: '0 16px' },
});
const ContestThumb = styled.img({
  flexShrink: 0,
  width: 48,
  height: 48,
  borderRadius: 6,
  objectFit: 'cover',
});
const BannerThumb = styled.img({
  flexShrink: 0,
  height: 48,
  maxWidth: 204,
  borderRadius: 6,
  objectFit: 'cover',
});
const Columns = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  gap: 24,
});
const ColumnTitle = styled.h3({
  display: 'block',
  margin: '0 0 8px',
  color: c.gray500,
  ...textStyle.metaText,
});
const Summary = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  padding: 20,
  border: `1px solid ${c.gray200}`,
  borderRadius: 12,
  background: c.white,
});
const SummaryRows = styled.dl({
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  margin: 0,
  '& > div': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  '& > div:last-of-type': { paddingTop: 14, borderTop: `1px solid ${c.gray200}` },
  '& dt': { flexShrink: 0, color: c.gray500, ...textStyle.metaText },
  '& dd': { margin: 0, color: c.gray900, textAlign: 'right', ...textStyle.subtitle },
});
const Amount = styled.dd({
  '&&': {
    color: c.primary,
    fontSize: mobileFontSize(24),
    fontWeight: 600,
    lineHeight: 1.3,
    letterSpacing: '-0.24px',
  },
});
const Notice = styled.small({ color: c.gray500, wordBreak: 'keep-all', ...textStyle.metaText });
const PromotionOptions = styled.div({ display: 'flex', flexDirection: 'column', gap: 8 });
const PromotionOption = styled.label({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  padding: '12px 16px',
  border: `1px solid ${c.gray200}`,
  borderRadius: 12,
  cursor: 'pointer',
  '&:has(input:checked)': { borderColor: c.primary, background: c.paleBlue },
  '&:focus-within': { borderColor: c.primary },
  '& input': { margin: '3px 0 0', accentColor: c.primary, flexShrink: 0 },
  '& > span': { flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
  '& strong': { color: c.gray900, ...textStyle.subtitle },
  '& small': { color: c.gray700, wordBreak: 'keep-all', ...textStyle.metaText },
});
const Links = styled.div({ display: 'flex', gap: 16, marginTop: 'auto' });
const ProductLink = styled(Link)({
  alignSelf: 'flex-start',
  color: c.primary,
  textDecoration: 'none',
  ...textStyle.subtitle,
  '&:hover': { textDecoration: 'underline' },
});
const PeriodOptions = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 8,
});
const PeriodOption = styled.button({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 4,
  padding: '10px 4px',
  border: `1px solid ${c.gray200}`,
  borderRadius: 6,
  background: c.white,
  color: c.gray900,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  ...textStyle.metaText,
  '&[aria-pressed=true]': { borderColor: c.primary, background: c.lightBlue, color: c.primary },
  '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 2 },
});
const CalendarDayPicker = styled(DayPicker)({
  '--rdp-accent-color': c.primary,
  '--rdp-accent-background-color': c.lightBlue,
  '--rdp-today-color': c.primary,
  '--rdp-day-width': '30px',
  '--rdp-day-height': '30px',
  '--rdp-day_button-width': '30px',
  '--rdp-day_button-height': '30px',
  '--rdp-day_button-border': 'none',
  '--rdp-selected-border': 'none',
  '--rdp-nav_button-width': '22px',
  '--rdp-nav_button-height': '22px',
  '--rdp-nav-height': '26px',
  '--rdp-weekday-opacity': 1,
  '--rdp-outside-opacity': 1,
  fontFamily: textStyle.metaText.fontFamily,
  '.rdp-months, .rdp-month, .rdp-month_grid': { width: '100%', maxWidth: 'none' },
  '.rdp-month_caption': { ...textStyle.subtitle, color: c.gray900, justifyContent: 'center' },
  '.rdp-weekday': { ...textStyle.label, color: c.gray500 },
  '.rdp-day_button': { ...textStyle.metaText, margin: '0 auto', color: c.gray900 },
  '.ad-period:not(.rdp-outside)': { background: c.lightBlue },
  '.rdp-selected:not(.rdp-outside) .rdp-day_button': {
    border: 0,
    background: c.primary,
    color: c.white,
  },
  '.rdp-outside .rdp-day_button': { color: c.gray300 },
  '.rdp-chevron': { fill: c.gray700 },
});
