'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { Icon } from '@/components/common/Primitives';
import { colors as c, shadows } from '@/styles/design';
import { textStyle } from '@/styles/typography';

interface MoreMenuProps {
  /** '공유' 항목 — ShareMenu의 공유 다이얼로그를 연다. */
  onShare: () => void;
  reportHref: string;
  /** 있으면 '삭제' 항목을 보여준다(작성자 전용). */
  onDelete?: () => void;
}

/** 공모전·팀 모집글 상세 헤더의 세로 점(⋮) 버튼 — 누르면 공유·신고(작성자는 삭제) 메뉴를 펼친다. */
export function MoreMenu({ onShare, reportHref, onDelete }: MoreMenuProps) {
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
        <Icon src="/assets/icons/more-vertical.svg" size={24} alt="" />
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
          {onDelete && (
            <MenuItem
              as="button"
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <Icon src="/assets/icons/trash.svg" size={14} alt="" />
              삭제
            </MenuItem>
          )}
        </Menu>
      )}
    </Root>
  );
}

const Root = styled.div({ position: 'relative', display: 'inline-flex' });
// Figma 1744:8869 — 헤더 오른쪽 위 24×24 세로 점 아이콘(테두리·배경 없음).
const Trigger = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
  padding: 0,
  border: 0,
  borderRadius: 4,
  background: 'transparent',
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
