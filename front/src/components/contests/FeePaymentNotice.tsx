import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { toSafeHttpUrl } from './ContestDetailPage.logic';

type FeeChallenge = {
  price?: number;
  feePaymentMethod?: string;
  feeBankName?: string | null;
  feeAccountNumber?: string | null;
  feeAccountHolder?: string | null;
  feePaymentUrl?: string | null;
};

/** 주최 측이 직접 받는(계좌·자체 링크) 유료 공고인지. 세모챌 결제·무료는 false. */
export function hasDirectFeePayment(challenge: FeeChallenge | undefined) {
  if (!challenge || (challenge.price ?? 0) <= 0) return false;
  if (challenge.feePaymentMethod === 'bank_transfer') return Boolean(challenge.feeAccountNumber);
  if (challenge.feePaymentMethod === 'external_link')
    return Boolean(toSafeHttpUrl(challenge.feePaymentUrl));
  return false;
}

/** 계좌 이체·자체 결제 링크로 참가비를 받는 공고의 납부 안내. 해당 없으면 아무것도 그리지 않는다. */
export function FeePaymentNotice({ challenge }: { challenge: FeeChallenge | undefined }) {
  if (!challenge || !hasDirectFeePayment(challenge)) return null;
  const amount = `${(challenge.price ?? 0).toLocaleString('ko-KR')}원`;
  if (challenge.feePaymentMethod === 'bank_transfer') {
    return (
      <Notice>
        <span>{formatFeeAccount(challenge)}</span>
        <span>참가비 {amount}을 위 계좌로 입금해 주세요.</span>
      </Notice>
    );
  }
  const paymentUrl = toSafeHttpUrl(challenge.feePaymentUrl);
  if (!paymentUrl) return null;
  return (
    <Notice>
      <span>참가비 {amount}은 주최 측 결제 페이지에서 결제해 주세요.</span>
      <a href={paymentUrl} target="_blank" rel="noopener noreferrer">
        참가비 결제하러 가기
      </a>
    </Notice>
  );
}

const Notice = styled.div({
  ...textStyle.body,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  color: c.gray700,
  overflowWrap: 'anywhere',
  '& a': { color: c.primary, textDecoration: 'underline', width: 'fit-content' },
});

export function formatFeeAccount(challenge: FeeChallenge) {
  const holder = challenge.feeAccountHolder?.trim();
  return [
    challenge.feeBankName?.trim(),
    challenge.feeAccountNumber?.trim(),
    holder ? '(예금주 ' + holder + ')' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
