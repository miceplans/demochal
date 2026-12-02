'use client';

import Link from 'next/link';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

/**
 * 결제 직전 확인(전자상거래법 제8조 — 주문 내용 확인 및 결제 의사 확인). 체크해야 결제 버튼이 열린다.
 * refundHref는 호스트별 환불 정책 경로(일반 `/refund-policy`, 기관은 useBizHref로 만든 경로)다.
 */
export function PaymentConsentCheck({
  checked,
  onChange,
  refundHref,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  refundHref: string;
}) {
  return (
    <Label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <Required>(필수)</Required> 주문 내용을 확인했으며, 결제 및{' '}
        <RefundLink href={refundHref} target="_blank" rel="noopener noreferrer">
          환불 정책
        </RefundLink>
        에 동의합니다.
      </span>
    </Label>
  );
}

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
const RefundLink = styled(Link)({ color: c.gray700, textDecoration: 'underline' });
