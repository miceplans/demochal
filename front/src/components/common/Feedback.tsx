'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
const Dialog = styled.dialog<{ width: number }>(({ width }) => ({
  margin: 'auto',
  padding: 0,
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 12,
  width,
  maxWidth: 'calc(100vw - 32px)',
  overflow: 'hidden',
  color: c.gray900,
  '&::backdrop': { background: 'rgb(0 0 0 / .3)', animation: 'semo-backdrop-in .2s ease-out' },
  '&[open]': {
    display: 'flex',
    flexDirection: 'column',
    animation: 'semo-modal-in .22s cubic-bezier(0.22, 1, 0.36, 1)',
  },
  '@keyframes semo-modal-in': {
    from: { opacity: 0, transform: 'translateY(12px) scale(0.97)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@keyframes semo-backdrop-in': {
    from: { opacity: 0 },
    to: { opacity: 1 },
  },
}));
// 여백과 스크롤을 안쪽에 둬야 배경(dialog 자신)과 내용·스크롤바 클릭을 구분할 수 있다.
const Body = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minHeight: 0,
  overflowY: 'auto',
  padding: 24,
  [mobile]: { padding: 18 },
});
export function Modal({
  open,
  onClose,
  title,
  width = 360,
  dismissible = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  /** false면 배경 클릭·Esc로 닫히지 않는다(선택이 꼭 필요하거나 작성 내용이 사라지는 모달). */
  dismissible?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <Dialog
      ref={ref}
      width={width}
      aria-label={title}
      onCancel={(e) => {
        // 닫힘은 open으로만 제어한다(onClose가 다른 단계로 되돌리는 모달도 있다).
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onKeyDown={(e) => {
        // Chrome은 Esc를 연달아 누르면 cancel 없이 닫으므로 키 입력 단계에서 막는다.
        if (!dismissible && e.key === 'Escape') e.preventDefault();
      }}
      // 입력창에서 드래그하다 배경에서 손을 떼도 닫히지 않게 누른 지점으로 판단한다.
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <Body>
        <h2 style={{ fontSize: mobileFontSize(16) }}>{title}</h2>
        {children}
      </Body>
    </Dialog>
  );
}
