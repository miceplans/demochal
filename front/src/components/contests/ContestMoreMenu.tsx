'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { Icon } from '@/components/common/Primitives';
import { colors as c, shadows } from '@/styles/design';
import { textStyle } from '@/styles/typography';

interface ContestMoreMenuProps {
  /** '공유' 항목 — ShareMenu의 공유 다이얼로그를 연다. */
  onShare: () => void;
  reportHref: string;
}

/** 공모전 상세 상단 세로 점(⋮) 버튼 — 누르면 공유·신고 메뉴를 펼친다. */
export function ContestMoreMenu({ onShare, reportHref }: ContestMoreMenuProps) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <Root ref={rootRef}>
      <Trigger
        type="button"
        aria-label="더보기"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg width={14} height={14} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </Trigger>
      {open && (
        <Menu id={menuId} role="menu">
          <MenuItem
            as="button"
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onShare();
            }}
          >
            <Icon src="/assets/icons/share-outline.svg" size={14} alt="" />
            공유
          </MenuItem>
          <MenuItem as={Link} href={reportHref} role="menuitem" onClick={() => setOpen(false)}>
            <Icon src="/assets/icons/report.svg" size={14} alt="" />
            신고
          </MenuItem>
        </Menu>
      )}
    </Root>
  );
}

const Root = styled.div({ position: 'relative', display: 'inline-flex' });
const Trigger = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'border-box',
  width: 26,
  height: 26,
  padding: 0,
  borderRadius: 8,
  border: `0.5px solid ${c.gray100}`,
  background: 'transparent',
  color: c.gray700,
  cursor: 'pointer',
  transition: 'background 0.15s ease',
  '&:hover, &[aria-expanded="true"]': { background: c.gray50 },
});
const Menu = styled.div({
  position: 'absolute',
  top: 'calc(100% + 4px)',
  right: 0,
  zIndex: 10,
  display: 'flex',
  flexDirection: 'column',
  minWidth: 96,
  padding: 4,
  borderRadius: 8,
  border: `0.5px solid ${c.gray100}`,
  background: c.white,
  boxShadow: shadows.card,
});
const MenuItem = styled.a({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 8px',
  borderRadius: 6,
  border: 0,
  background: 'transparent',
  ...textStyle.metaText,
  color: c.gray700,
  textAlign: 'left',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  '&:hover': { background: c.gray50 },
});
