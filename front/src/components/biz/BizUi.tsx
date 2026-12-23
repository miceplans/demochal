'use client';

import styled from '@emotion/styled';
import type { ReactNode } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';

/**
 * biz 콘솔 공통 규격 — 카드 1px gray200 · 모서리 12px · 안쪽 여백 20px,
 * 버튼·입력창 모서리 8px, 섹션 제목 19px/700. 화면마다 카드/제목을 새로 정의하지 않는다.
 */
export const BIZ_RADIUS = 12;
export const BIZ_CONTROL_RADIUS = 8;
export const bizBorder = `1px solid ${c.gray200}`;

export const BizCard = styled.section({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minWidth: 0,
  padding: 20,
  border: bizBorder,
  borderRadius: BIZ_RADIUS,
  background: c.white,
});

export const CardTitle = styled.h2({ margin: 0, ...textStyle.h2_2, color: c.gray900 });

export const CardHeader = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
});

export const KpiLabel = styled.span({ ...textStyle.caption, color: c.gray700 });
export const KpiValue = styled.strong({
  fontSize: mobileFontSize(28),
  fontWeight: 700,
  color: c.gray900,
});

/** 빈 상태 — 카드 안에서 같은 높이·같은 색으로 보여준다. */
export const EmptyNote = styled.p({
  margin: 0,
  padding: '24px 0',
  textAlign: 'center',
  ...textStyle.caption,
  color: c.gray500,
});

/**
 * 증감 표기. 비교 기준이 없으면(null) '신규', 0%는 회색, 증가는 초록, 감소는 빨강.
 * `suffix`로 '전주 대비' 같은 기준을 붙인다.
 */
export function DeltaText({
  percent,
  suffix = '전주 대비',
}: {
  percent?: number | null;
  suffix?: string;
}) {
  if (percent === undefined) return null;
  const tone = percent === null || percent === 0 ? 'flat' : percent > 0 ? 'up' : 'down';
  const text =
    percent === null ? '신규' : `${percent > 0 ? '+' : ''}${percent}% ${suffix}`.trimEnd();
  return <DeltaSpan data-tone={tone}>{text}</DeltaSpan>;
}

const DeltaSpan = styled.span({
  ...textStyle.metaText,
  color: c.gray500,
  '&[data-tone="up"]': { color: c.green },
  '&[data-tone="down"]': { color: c.red },
});

/**
 * 광고 상태 배지 — 대시보드·광고 관리가 같은 색을 쓴다.
 * 진행중=초록, 결제 대기·이미지 등록 필요=주황(조치 필요), 시작 대기=파랑, 종료·일시 정지=회색.
 */
export function adStatusTone(label: string): BadgeTone {
  if (label === '진행중') return 'green';
  if (label === '결제 대기' || label === '이미지 등록 필요') return 'amber';
  if (label === '시작 대기') return 'blue';
  return 'gray';
}

export const StatusBadge = styled(Badge)({ ...textStyle.label, whiteSpace: 'nowrap' });

export function AdStatusBadge({ label }: { label: string }) {
  return <StatusBadge tone={adStatusTone(label)}>{label}</StatusBadge>;
}

/** 보조 텍스트 링크(편집·더보기) — 경고색(주황)이 아니라 중립색을 쓴다. */
export const TextLink = styled.span({
  ...textStyle.overline,
  color: c.gray700,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
});

export const SegmentGroup = styled.div({ display: 'flex', gap: 4 });
export const SegmentButton = styled.button({
  border: 0,
  padding: '6px 10px',
  borderRadius: BIZ_CONTROL_RADIUS,
  background: c.gray100,
  color: c.gray700,
  ...textStyle.overline,
  '&[aria-pressed="true"]': { background: c.primary, color: c.white },
});

export function Segments<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <SegmentGroup role="group" aria-label={label}>
      {options.map((option) => (
        <SegmentButton
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </SegmentButton>
      ))}
    </SegmentGroup>
  );
}

/** 목록 검색·필터 줄. */
export const FilterBar = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
});
export const SearchInput = styled.input({
  flex: '1 1 240px',
  maxWidth: 360,
  height: 40,
  padding: '0 14px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: BIZ_CONTROL_RADIUS,
  background: c.white,
  ...textStyle.caption,
  '&::placeholder': { color: c.gray500 },
  '&:focus': { outline: 'none', borderColor: c.primary },
});
