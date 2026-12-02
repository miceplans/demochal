'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import styled from '@emotion/styled';
import { Button } from '@/components/common/Primitives';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { generated } from '@semochal/api-client';

const PageWrap = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 16,
  minHeight: 'calc(100dvh - 44px)',
  padding: '40px 20px',
  boxSizing: 'border-box',
  textAlign: 'center',
});
const Title = styled.h1({
  color: c.gray900,
  fontSize: mobileFontSize(28),
  fontWeight: 600,
  lineHeight: 1.3,
  letterSpacing: '-0.02em',
  [mobile]: { fontSize: mobileFontSize(22) },
});
const Description = styled.p({
  color: c.gray500,
  fontSize: mobileFontSize(15),
  lineHeight: 1.6,
  margin: 0,
  wordBreak: 'keep-all',
});
const Actions = styled.div({
  display: 'flex',
  gap: 10,
  marginTop: 12,
  flexWrap: 'wrap',
  justifyContent: 'center',
});

export function PaymentFailPage() {
  const router = useRouter();
  // 토스 failUrl 쿼리(message·code·orderId)는 클라이언트에서만 확정되므로 Suspense 경계 하위에서 읽는다.
  const searchParams = useSearchParams();
  const message = searchParams.get('message');
  const orderId = searchParams.get('orderId');
  const flow = searchParams.get('flow');
  // 'design'은 광고와 같은 기업(BIZ) 결제 흐름이지만 돌아갈 화면·안내 문구가 다르다.
  const isAdFlow = flow === 'ad' || flow === 'design';
  const adHome = flow === 'design' ? '/biz/design-products' : '/biz/ads';
  const adHomeLabel = flow === 'design' ? '디자인 상품으로 이동' : '광고 관리로 이동';

  useEffect(() => {
    if (!orderId) return;
    void generated.cancelOrder(orderId).catch(() => {
      // Toss may have already canceled the order; the failure page remains safe to show.
    });
  }, [orderId]);

  return (
    <PageWrap>
      <Title>결제를 완료하지 못했어요</Title>
      <Description>{message ?? '결제가 취소됐거나 중단됐어요. 다시 시도해주세요.'}</Description>
      <Actions>
        <Button onClick={() => router.push(isAdFlow ? adHome : '/explore')}>
          {isAdFlow ? adHomeLabel : '다시 신청하기'}
        </Button>
        <Button onClick={() => router.push('/')} tone="outline">
          홈으로
        </Button>
      </Actions>
    </PageWrap>
  );
}
