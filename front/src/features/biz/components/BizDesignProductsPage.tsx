'use client';

import { useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { BizContent, PrimaryButton, SectionTitle, useBizHref } from '@/components/biz/BizShell';
import { PaymentConsentCheck } from '@/components/legal/PaymentConsentCheck';
import { LoadingState } from '@/components/common/LoadingState';
import { useToast } from '@/components/common/Toast';
import { requestBizPayment } from '@/lib/payments';
import {
  isBizPaymentEnabled,
  PAYMENTS_DISABLED_DESCRIPTION,
  PAYMENTS_DISABLED_TITLE,
} from '@/lib/payments-gate';
import { apiErrorMessage } from '@/lib/api-error';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

export function BizDesignProductsPage() {
  const toast = useToast();
  const productsQuery = generated.useListDesignProducts();
  const createOrder = generated.useCreateDesignProductOrder();
  const cancelOrder = generated.useCancelOrder();
  const [buyingCode, setBuyingCode] = useState<string | null>(null);
  // 구매 전에 주문 내용 확인·결제 동의를 받는다.
  const [paymentAgreed, setPaymentAgreed] = useState(false);
  const hrefOf = useBizHref();
  const products = productsQuery.data?.status === 200 ? productsQuery.data.data : [];

  const buy = async (code: (typeof products)[number]['code']) => {
    if (buyingCode || !paymentAgreed) return;
    if (!isBizPaymentEnabled()) {
      toast.error(PAYMENTS_DISABLED_TITLE, PAYMENTS_DISABLED_DESCRIPTION);
      return;
    }
    setBuyingCode(code);
    try {
      const created = await createOrder.mutateAsync({ data: { productCode: code } });
      if (created.status !== 201) throw new Error('예상하지 못한 응답입니다.');
      const order = created.data;
      try {
        // bz 서브도메인에서는 KCP 네이버페이, 그 외에는 토스 결제창이 열린다(lib/payments 참고).
        const started = await requestBizPayment({
          orderId: order.id,
          amount: order.amount,
          orderName: order.name,
          flow: 'design',
        });
        if (!started)
          throw new Error('결제창을 열 수 없습니다. 결제 클라이언트 키 설정을 확인해 주세요.');
      } catch (error) {
        // 결제창 진입에 실패하면 남는 pending 주문을 정리한다.
        await cancelOrder.mutateAsync({ id: order.id }).catch(() => {});
        throw error;
      }
    } catch (error) {
      toast.error('주문에 실패했습니다', apiErrorMessage(error, '잠시 후 다시 시도해 주세요.'));
    } finally {
      setBuyingCode(null);
    }
  };

  return (
    <BizContent>
      <SectionTitle>디자인 상품</SectionTitle>
      <Notice>
        표시 금액은 부가세 포함 최종 결제 금액이며, 가격 산정 기준과 상품별 제작 기간은{' '}
        <Link href={hrefOf('/pricing')}>요금 안내</Link>에서 확인할 수 있습니다.
      </Notice>
      {productsQuery.isPending && <LoadingState label="디자인 상품을 불러오는 중" />}
      {products.length > 0 && (
        <PaymentConsentCheck
          checked={paymentAgreed}
          onChange={setPaymentAgreed}
          refundHref={hrefOf('/refund-policy')}
        />
      )}
      <List aria-label="디자인 상품 목록">
        {products.map((p) => (
          <Card key={p.code}>
            <Name>{p.name}</Name>
            <Desc>{p.description}</Desc>
            <Lead>제작 기간: {p.leadTime} · 결제일로부터 최대 2개월 내 납품</Lead>
            <Price>{p.price.toLocaleString()}원</Price>
            <PrimaryButton
              type="button"
              disabled={buyingCode !== null || !paymentAgreed}
              onClick={() => void buy(p.code)}
            >
              {buyingCode === p.code ? '결제창 여는 중…' : '구매하기'}
            </PrimaryButton>
          </Card>
        ))}
      </List>
    </BizContent>
  );
}

const List = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 24 });
const Card = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  width: 320,
  maxWidth: '100%',
  padding: 24,
  border: `1px solid ${c.gray200}`,
  borderRadius: 8,
});
const Name = styled.p({ ...textStyle.h3_2, color: c.gray900 });
const Desc = styled.p({ ...textStyle.body, color: c.gray700, flex: 1 });
const Lead = styled.p({ ...textStyle.caption, color: c.gray500 });
const Notice = styled.p({
  ...textStyle.body,
  color: c.gray700,
  marginBottom: 24,
  a: { color: c.primary, textDecoration: 'underline' },
});
const Price = styled.p({ ...textStyle.h2_2, color: c.primary });
