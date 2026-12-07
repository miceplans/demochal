'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import styled from '@emotion/styled';
import { Button } from '@/components/common/Primitives';
import { LegalDocument, legalTitle, type LegalKind } from '@/components/my/pages/LegalPage';
import { colors as c, shadows as s } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// 스크롤 끝 판정 여유(px) — 소수 픽셀 스크롤 오차로 끝에 닿지 못하는 경우를 막는다.
const END_TOLERANCE = 8;
// 패널(640px)과 좌우 여백(24px×2)이 다 들어가지 않는 폭부터는 전체 화면으로 띄운다.
const fullScreen = '@media (max-width: 688px)';

/**
 * 가입 동의 항목의 약관 전문을 띄운다. 문서를 끝까지 스크롤해야 `동의합니다`가 활성화된다
 * (내용이 짧아 스크롤이 없으면 바로 활성화). 동의하면 onAgree, 닫으면 onClose.
 * notice는 문서 위에 붙는 건별 안내(예: 지원서 제3자 제공의 실제 제공받는 기관)다.
 */
export function ConsentDocumentDialog({
  kind,
  notice,
  onAgree,
  onClose,
}: {
  kind: LegalKind;
  notice?: ReactNode;
  onAgree: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [readToEnd, setReadToEnd] = useState(false);

  const checkReadToEnd = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - END_TOLERANCE) setReadToEnd(true);
  }, []);

  useLayoutEffect(checkReadToEnd, [checkReadToEnd]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <Backdrop
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <Panel role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <Header>
          <h2 id={titleId}>{legalTitle(kind)}</h2>
          <CloseButton type="button" aria-label="닫기" onClick={onClose}>
            ×
          </CloseButton>
        </Header>
        <Scroll ref={scrollRef} onScroll={checkReadToEnd} tabIndex={0} aria-label="약관 전문">
          {notice && <Notice>{notice}</Notice>}
          <LegalDocument kind={kind} hideTitle />
        </Scroll>
        <Footer>
          <Hint aria-live="polite">
            {readToEnd ? '내용을 모두 확인했어요.' : '약관을 끝까지 읽으면 동의할 수 있어요.'}
          </Hint>
          <Button type="button" disabled={!readToEnd} onClick={onAgree}>
            동의합니다
          </Button>
        </Footer>
      </Panel>
    </Backdrop>,
    document.body,
  );
}

const Backdrop = styled.div({
  position: 'fixed',
  zIndex: 100,
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: 'rgba(17, 17, 17, .2)',
  [fullScreen]: { padding: 0, placeItems: 'stretch' },
});
const Panel = styled.div({
  width: 'min(100%, 640px)',
  maxHeight: 'min(80vh, 760px)',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 12,
  background: c.white,
  boxShadow: s.modal,
  overflow: 'hidden',
  [fullScreen]: {
    width: '100%',
    height: '100dvh',
    maxHeight: 'none',
    borderRadius: 0,
    boxShadow: 'none',
  },
});
const Header = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
  padding: '20px 24px',
  borderBottom: `0.5px solid ${c.gray100}`,
  '& h2': { margin: 0, ...textStyle.h2, color: c.gray900 },
  [fullScreen]: { padding: 'calc(16px + env(safe-area-inset-top)) 16px 16px' },
});
const CloseButton = styled.button({
  border: 0,
  background: 'transparent',
  padding: 4,
  fontSize: 24,
  lineHeight: 1,
  color: c.gray500,
  cursor: 'pointer',
});
const Scroll = styled.div({
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  padding: 24,
  overscrollBehavior: 'contain',
});
const Footer = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
  padding: '16px 24px',
  borderTop: `0.5px solid ${c.gray100}`,
  [fullScreen]: {
    flexDirection: 'column',
    alignItems: 'stretch',
    padding: '16px 16px calc(16px + env(safe-area-inset-bottom))',
    '& button': { width: '100%', height: 52 },
  },
});
const Hint = styled.p({ margin: 0, ...textStyle.body, color: c.gray700 });
const Notice = styled.p({
  margin: '0 0 16px',
  padding: '12px 14px',
  borderRadius: 8,
  background: c.gray50,
  color: c.gray900,
  ...textStyle.bodyStrong,
});
