'use client';

import styled from '@emotion/styled';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// 옵션이 이 개수를 넘으면 목록을 2열로 펼친다(요소1 요소2 / 요소3).
const TWO_COLUMN_THRESHOLD = 6;

export interface DropdownOption {
  value: string;
  label: string;
}

type DropdownSize = 'L' | 'S';
interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  size?: DropdownSize;
  width?: number | string;
  /** 옵션이 많을 때: 목록을 버튼 폭의 한 줄짜리로 두고 안에서 스크롤한다. */
  scrollable?: boolean;
  /** scrollable 목록을 끝 가까이 내렸을 때. 옵션을 이어서 불러올 때 쓴다. */
  onReachEnd?: () => void;
  disabled?: boolean;
  onChange?: (value: string) => void;
  style?: CSSProperties;
  'aria-label'?: string;
}

const Wrapper = styled.div<{ $width: string }>`
  position: relative;
  width: ${({ $width }) => $width};
`;

const Trigger = styled.button<{ $size: DropdownSize; $hasValue: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 0 14px;
  height: ${({ $size }) => ($size === 'L' ? '44px' : '36px')};
  background: ${(p) => p.theme.colors.background};
  border: 0.5px solid ${(p) => p.theme.colors.gray[200]};
  border-radius: 8px;
  font-family: inherit;
  font-size: ${textStyle.body.fontSize};
  font-weight: ${textStyle.body.fontWeight};
  color: ${({ $hasValue, theme }) => ($hasValue ? '#111' : theme.colors.gray[500])};
  text-align: left;
  cursor: pointer;
  transition:
    box-shadow 0.15s ease,
    transform 0.1s ease;

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 2px solid ${(p) => p.theme.colors.foreground};
    outline-offset: -1px;
    box-shadow: ${(p) => p.theme.shadow.focus};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* 모바일에서는 닫힌 드롭다운 버튼을 작게 한다. */
  ${mobile} {
    height: ${({ $size }) => ($size === 'L' ? '38px' : '30px')};
    padding: 0 10px;
    gap: 6px;
    font-size: ${textStyle.mSubText.fontSize};
  }
`;

const Chevron = styled.span<{ $open: boolean }>`
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-right: 0.5px solid currentColor;
  border-bottom: 0.5px solid currentColor;
  transform: rotate(${(p) => (p.$open ? '-135deg' : '45deg')})
    translateY(${(p) => (p.$open ? '2px' : '-2px')});
  transition: transform 0.18s ease;

  ${mobile} {
    width: 6px;
    height: 6px;
  }
`;

// 트리거 폭(모바일 알약은 최대 110px)보다 긴 라벨이 고정 높이를 밀어내지 않도록 한 줄로 자른다.
const TriggerLabel = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Listbox = styled.ul<{ $columns: number; $scrollable: boolean }>`
  position: absolute;
  top: calc(100% + 9px);
  left: 0;
  z-index: 30;
  display: grid;
  grid-template-columns: repeat(${({ $columns }) => $columns}, minmax(0, 1fr));
  align-items: stretch;
  min-width: 100%;
  width: ${({ $columns }) => ($columns > 1 ? 'max-content' : 'auto')};
  max-width: calc(100vw - 32px);
  margin: 0;
  padding: 0;
  list-style: none;
  ${({ $columns, theme }) =>
    $columns > 1
      ? `
    background: ${theme.colors.background};
    border-radius: 8px;
    overflow: hidden;
    box-shadow: 0 4px 2px rgb(0 0 0 / 10%);
    & > li {
      border-radius: 0;
      box-shadow: none;
    }
  `
      : ''}
  ${({ $scrollable, theme }) =>
    $scrollable
      ? `
    width: 100%;
    max-height: 320px;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: ${theme.colors.background};
    border-radius: 8px;
    box-shadow: 0 4px 2px rgb(0 0 0 / 10%);
    & > li {
      border-radius: 0;
      box-shadow: none;
    }
  `
      : ''}
  transform-origin: top center;
  animation: semo-listbox-in 0.16s ease-out;
  @keyframes semo-listbox-in {
    from {
      opacity: 0;
      transform: translateY(-6px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
`;

const Option = styled.li<{ $radius: string; $active: boolean }>`
  display: flex;
  align-items: center;
  padding: 12px 20px;
  background: ${(p) => (p.$active ? p.theme.colors.gray[100] : p.theme.colors.background)};
  box-shadow: 0 4px 2px rgb(0 0 0 / 10%);
  border-radius: ${({ $radius }) => $radius};
  font-size: ${textStyle.caption.fontSize};
  font-weight: ${textStyle.caption.fontWeight};
  line-height: normal;
  color: #111;
  cursor: pointer;
  transition: background 0.12s ease;

  &:hover {
    background: ${(p) => p.theme.colors.gray[100]};
  }
`;

// 2열에서 옵션이 홀수일 때 마지막 줄의 빈 칸을 채워 직사각형 모양을 유지한다.
const Filler = styled.li`
  background: ${(p) => p.theme.colors.background};
`;

// 긴 라벨은 열린 목록에서 우측으로 늘어나 전체를 보여주고, 화면 폭을 넘어갈 때만 말줄임한다.
const OptionLabel = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export function Dropdown({
  options,
  value,
  defaultValue = '',
  placeholder = '요소를 선택하세요',
  size = 'L',
  width = '100%',
  scrollable = false,
  onReachEnd,
  disabled = false,
  onChange,
  style,
  'aria-label': ariaLabel,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const columns = !scrollable && options.length > TWO_COLUMN_THRESHOLD ? 2 : 1;

  const selectedValue = value !== undefined ? value : internalValue;
  const selectedIndex = options.findIndex((option) => option.value === selectedValue);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  // 키보드로 옮긴 항목이 스크롤 영역 밖이면 보이게 한다.
  useEffect(() => {
    if (!open || !scrollable) return;
    document
      .getElementById(`${listboxId}-option-${activeIndex}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, scrollable, activeIndex, listboxId]);

  const openListbox = () => {
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const select = (index: number) => {
    const option = options[index];
    if (!option) return;
    setInternalValue(option.value);
    setOpen(false);
    onChange?.(option.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (open) select(activeIndex);
        else openListbox();
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (!open) openListbox();
        else setActiveIndex((i) => Math.min(i + columns, options.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (open) setActiveIndex((i) => Math.max(i - columns, 0));
        break;
      case 'ArrowRight':
        if (open && columns > 1) {
          event.preventDefault();
          setActiveIndex((i) => Math.min(i + 1, options.length - 1));
        }
        break;
      case 'ArrowLeft':
        if (open && columns > 1) {
          event.preventDefault();
          setActiveIndex((i) => Math.max(i - 1, 0));
        }
        break;
      case 'Home':
        if (open) setActiveIndex(0);
        break;
      case 'End':
        if (open) setActiveIndex(Math.max(options.length - 1, 0));
        break;
      case 'Escape':
        if (open) setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  const radiusFor = (index: number) => {
    const last = options.length - 1;
    if (columns === 1) {
      if (options.length === 1) return '8px';
      if (index === 0) return '8px 8px 0 0';
      if (index === last) return '0 0 8px 8px';
      return '0';
    }
    // 2열: 목록 컨테이너가 모서리를 둥글게 처리한다.
    return '0';
  };

  return (
    <Wrapper
      ref={rootRef}
      onKeyDown={onKeyDown}
      style={style}
      $width={typeof width === 'number' ? `${width}px` : width}
    >
      <Trigger
        type="button"
        $size={size}
        $hasValue={Boolean(selected)}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openListbox())}
      >
        <TriggerLabel>{selected ? selected.label : placeholder}</TriggerLabel>
        <Chevron aria-hidden="true" $open={open} />
      </Trigger>
      {open && options.length > 0 ? (
        <Listbox
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          $columns={columns}
          $scrollable={scrollable}
          onScroll={
            scrollable && onReachEnd
              ? ({ currentTarget: list }) => {
                  if (list.scrollHeight - list.scrollTop - list.clientHeight < 80) onReachEnd();
                }
              : undefined
          }
        >
          {options.map((option, index) => (
            <Option
              key={option.value}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={option.value === selectedValue}
              $radius={radiusFor(index)}
              $active={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => select(index)}
            >
              <OptionLabel>{option.label}</OptionLabel>
            </Option>
          ))}
          {columns > 1 && options.length % 2 === 1 ? <Filler aria-hidden="true" /> : null}
        </Listbox>
      ) : null}
    </Wrapper>
  );
}
