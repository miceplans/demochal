'use client';

import { useCallback, useState } from 'react';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { ConsentDocumentDialog } from './ConsentDocumentDialog';

/**
 * 지원서 제출 전 개인정보 제3자 제공 동의(개인정보 보호법 제17조) — 지원서를 주최 기관회원에게 제공한다.
 * 가입 동의와 같이 전문을 끝까지 읽고 `동의합니다`를 눌러야 체크된다. 한 번 읽은 뒤에는 바로 켜고 끈다.
 */
export function ApplicationConsentCheck({
  recipient,
  checked,
  onChange,
}: {
  recipient: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const [read, setRead] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  const toggle = () => {
    if (checked) onChange(false);
    else if (read) onChange(true);
    else setOpen(true);
  };

  return (
    <>
      <Row>
        <Label>
          <input type="checkbox" checked={checked} onChange={toggle} />
          <span>
            <Required>(필수)</Required> 개인정보 제3자 제공 동의 (제공받는 자: {recipient})
          </span>
        </Label>
        <ViewButton type="button" onClick={() => setOpen(true)}>
          보기
        </ViewButton>
      </Row>
      {open && (
        <ConsentDocumentDialog
          kind="application-consent"
          notice={`제공받는 자: ${recipient}`}
          onAgree={() => {
            setRead(true);
            onChange(true);
            setOpen(false);
          }}
          onClose={close}
        />
      )}
    </>
  );
}

const Row = styled.div({ display: 'flex', alignItems: 'flex-start', gap: 8 });
const Label = styled.label({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  cursor: 'pointer',
  ...textStyle.caption,
  color: c.gray700,
  wordBreak: 'keep-all',
  '& input': { margin: '2px 0 0', accentColor: c.primary, flexShrink: 0 },
});
const Required = styled.span({ color: c.primary });
const ViewButton = styled.button({
  border: 0,
  background: 'transparent',
  padding: 0,
  cursor: 'pointer',
  flexShrink: 0,
  ...textStyle.caption,
  color: c.gray500,
  textDecoration: 'underline',
});
