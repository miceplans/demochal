'use client';
import Image from 'next/image';
import { useState } from 'react';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

/** Figma 탐색 필터 사이드바(FilterSidebar) 구성 요소 — 그룹 제목 + 칩/체크박스. */
export function FilterGroup({
  title,
  children,
  fit = false,
}: {
  title: string;
  children: React.ReactNode;
  /** true면 내용 폭만큼만 차지한다(가로 패널용). */
  fit?: boolean;
}) {
  return (
    <Group $fit={fit}>
      <GroupTitle>{title}</GroupTitle>
      {children}
    </Group>
  );
}

export function ChipFilter({
  options,
  selected,
  onToggle,
  ariaLabel,
  maxWidth,
  pill = false,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  ariaLabel: string;
  maxWidth?: number;
  /** 팝오버용: 테두리 없는 회색 알약 칩. 선택하면 파란 채움. */
  pill?: boolean;
}) {
  return (
    <Chips
      role="group"
      aria-label={ariaLabel}
      $pill={pill}
      style={maxWidth ? { maxWidth } : undefined}
    >
      {options.map((option) => {
        const on = selected.includes(option);
        return (
          <ChipButton
            key={option}
            type="button"
            aria-pressed={on}
            $on={on}
            $pill={pill}
            onClick={() => onToggle(option)}
          >
            {option}
          </ChipButton>
        );
      })}
    </Chips>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <CheckRow>
      <CheckInput type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </CheckRow>
  );
}

/** 옵션을 세로 `rows`개씩 채워 2열로 나누는 체크박스 목록(Figma 대상/주최기관 배치). */
export function CheckFilter({
  options,
  selected,
  onToggle,
  rows,
  columnGap,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  rows: number;
  columnGap: number;
}) {
  return (
    <CheckGrid $rows={rows} $columnGap={columnGap}>
      {options.map((option) => (
        <Checkbox
          key={option}
          label={option}
          checked={selected.includes(option)}
          onChange={() => onToggle(option)}
        />
      ))}
    </CheckGrid>
  );
}

/** 필터 사이드바 안에서 바로 공모전 키워드를 검색하는 입력칸. */
export function FilterSearch({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
}) {
  return (
    <SearchForm
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <SearchIcon src="/assets/icons/search.webp" alt="" width={14} height={14} />
      <SearchInput
        type="search"
        aria-label="필터 내 공모전 검색"
        placeholder="공모전 이름 검색"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </SearchForm>
  );
}

/**
 * 상금 범위 직접 입력(만원 단위). 슬라이더와 같은 값을 공유하며, 입력 중에는 목록을 다시
 * 불러오지 않도록 포커스를 잃거나 Enter를 누를 때 확정한다. 범위를 벗어나면 끝값으로 맞추고,
 * 최솟값이 최댓값을 넘지 않게 한다. 비우면 해당 끝을 제한 없음(min/max)으로 되돌린다.
 */
export function RangeNumberInputs({
  min,
  max,
  value,
  onChange,
  unit,
  minAriaLabel,
  maxAriaLabel,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  unit: string;
  minAriaLabel: string;
  maxAriaLabel: string;
}) {
  // 편집 중인 칸의 문자열. null이면 확정된 값을 보여 준다.
  const [draft, setDraft] = useState<{ side: 0 | 1; text: string } | null>(null);
  const commit = () => {
    if (!draft) return;
    const parsed = draft.text === '' ? null : Number(draft.text);
    const [from, to] = value;
    const next: [number, number] =
      draft.side === 0
        ? [Math.min(Math.max(parsed ?? min, min), to), to]
        : [from, Math.max(Math.min(parsed ?? max, max), from)];
    setDraft(null);
    if (next[0] !== from || next[1] !== to) onChange(next);
  };
  const field = (side: 0 | 1, ariaLabel: string) => (
    <NumberInput
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={draft?.side === side ? draft.text : value[side].toLocaleString()}
      onFocus={(e) => {
        setDraft({ side, text: String(value[side]) });
        const input = e.currentTarget;
        requestAnimationFrame(() => input.select());
      }}
      onChange={(e) => setDraft({ side, text: e.target.value.replace(/[^0-9]/g, '') })}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
  return (
    <RangeInputs>
      {field(0, minAriaLabel)}
      <span aria-hidden="true">~</span>
      {field(1, maxAriaLabel)}
      <span>{unit}</span>
    </RangeInputs>
  );
}

export const toggleValue = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

const Group = styled.div<{ $fit: boolean }>(({ $fit }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  width: $fit ? 'auto' : '100%',
}));
const GroupTitle = styled.h3({ ...textStyle.subtitle, color: c.gray900, margin: 0 });
const Chips = styled.div<{ $pill?: boolean }>(({ $pill }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: $pill ? 8 : '4px 6px',
}));
const ChipButton = styled.button<{ $on: boolean; $pill?: boolean }>(({ $on, $pill }) =>
  $pill
    ? {
        ...textStyle[$on ? 'caption2' : 'caption'],
        padding: '9px 16px',
        borderRadius: 20,
        border: 0,
        background: $on ? c.primary : c.gray100,
        color: $on ? c.white : c.gray700,
        cursor: 'pointer',
        transition: 'background 0.15s ease, color 0.15s ease',
        '&:hover': { background: $on ? c.primary : c.gray200 },
      }
    : {
        ...textStyle[$on ? 'overline' : 'metaText'],
        padding: '5px 10px',
        borderRadius: 20,
        border: $on ? '0.5px solid transparent' : `0.5px solid ${c.gray300}`,
        background: $on ? c.primary : c.white,
        color: $on ? c.white : c.gray700,
        cursor: 'pointer',
        // 선택 토글이 뚝 끊기지 않도록 Primitives Chip과 같은 전환을 적용한다.
        transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease',
        '&:hover': { background: $on ? c.primary : c.gray50 },
      },
);
const CheckGrid = styled.div<{ $rows: number; $columnGap: number }>(({ $rows, $columnGap }) => ({
  display: 'grid',
  gridAutoFlow: 'column',
  gridTemplateRows: `repeat(${$rows}, auto)`,
  gridAutoColumns: 'max-content',
  gap: `10px ${$columnGap}px`,
}));
const CheckRow = styled.label({
  ...textStyle.caption,
  color: c.gray700,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});
const SearchForm = styled.form({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  height: 36,
  padding: '0 10px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  '&:focus-within': { borderColor: c.primary, boxShadow: `0 0 0 2px ${c.overlaySemo}` },
});
const RangeInputs = styled.div({
  ...textStyle.caption,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  color: c.gray700,
  whiteSpace: 'nowrap',
});
const NumberInput = styled.input({
  ...textStyle.caption,
  width: '100%',
  minWidth: 0,
  height: 32,
  padding: '0 8px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  color: c.gray900,
  textAlign: 'right',
  outline: 'none',
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  '&:focus': { borderColor: c.primary, boxShadow: `0 0 0 2px ${c.overlaySemo}` },
});
const SearchIcon = styled(Image)({ flexShrink: 0, opacity: 0.7 });
const SearchInput = styled.input({
  width: '100%',
  minWidth: 0,
  padding: 0,
  border: 0,
  outline: 'none',
  background: 'transparent',
  ...textStyle.caption,
  color: c.gray900,
  '&::placeholder': { color: c.gray500 },
});
const CheckInput = styled.input({
  appearance: 'none',
  flexShrink: 0,
  width: 16,
  height: 16,
  margin: 0,
  borderRadius: 3,
  border: `0.5px solid ${c.gray300}`,
  background: c.white,
  cursor: 'pointer',
  '&:checked': {
    background: `${c.primary} url(/assets/icons/biz-checkbox-check.svg) center / 16px 16px no-repeat`,
    borderColor: c.primary,
  },
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 2 },
});
