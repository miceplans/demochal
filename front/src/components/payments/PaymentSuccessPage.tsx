'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import styled from '@emotion/styled';
import { Button } from '@/components/common/Primitives';
import { generated } from '@semochal/api-client';
import { clearAdPaymentDraft } from '@/lib/ad-payment-draft';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';

// 서버는 웹훅(Toss 재검증)으로 정산하므로, 성공 리다이렉트 시점에는 주문이 아직 pending일 수 있다.
// 터미널 상태(paid/canceled)가 올 때까지 주문을 폴리한다.
const POLL_INTERVAL_MS = 2_000;
const POLL_TIMEOUT_MS = 30_000;

type PaymentState = 'checking' | 'paid' | 'failed' | 'timeout';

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
});
const Actions = styled.div({
  display: 'flex',
  gap: 10,
  marginTop: 12,
  flexWrap: 'wrap',
  justifyContent: 'center',
});
// paid 전환 시 콘텐츠가 페이드업으로 등장하고 확인 배지가 팝한다.
const PaidBlock = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 16,
  animation: 'semo-paid-rise 0.3s ease-out both',
  '@keyframes semo-paid-rise': {
    from: { opacity: 0, transform: 'translateY(8px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});
const PaidBadge = styled.span({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 56,
  height: 56,
  borderRadius: '50%',
  background: c.primary,
  animation: 'semo-paid-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both',
  animationDelay: '0.1s',
  '@keyframes semo-paid-pop': {
    from: { transform: 'scale(0.5)', opacity: 0 },
    to: { transform: 'scale(1)', opacity: 1 },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  img: { width: 28, height: 28 },
});

export function PaymentSuccessPage() {
  const router = useRouter();
  // 토스 successUrl 쿼리(paymentKey·orderId·amount)와 네이버페이 returnUrl 쿼리(resultCode·paymentId·orderId)는
  // 클라이언트에서만 확정되므로 Suspense 경계 하위에서 읽는다.
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId');
  const paymentKey = searchParams.get('paymentKey');
  // 네이버페이(bz, KCP 표준결제창)는 서버가 이미 승인·정산을 끝내고 본 페이지로 리다이렉트한다 —
  // 클라이언트 confirm 없이 주문 폴리만 수행한다(provider=kcp 표시).
  const provider = searchParams.get('provider');
  const flow = searchParams.get('flow');
  // 'design'은 광고와 같은 기업(BIZ) 결제 흐름이지만 돌아갈 화면·안내 문구가 다르다.
  const isAdFlow = flow === 'ad' || flow === 'design';
  const adHome = flow === 'design' ? '/biz/design-products' : '/biz/ads';
  const adHomeLabel = flow === 'design' ? '디자인 상품으로 이동' : '광고 관리로 이동';
  const valid = Boolean(orderId && paymentKey) || Boolean(orderId && provider === 'kcp');

  const [state, setState] = useState<PaymentState>('checking');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!valid || !orderId) return;

    let cancelled = false;
    const controller = new AbortController();
    const startedAt = Date.now();
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (next: PaymentState, nextMessage?: string) => {
      // 터미널 상태는 한 번만 적용한다 — 늦게 도착하는 진행 중 응답이
      // 타임아웃/다른 터미널 상태를 덮어쓰지 않게.
      if (cancelled || finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      setState(next);
      if (next === 'paid' && isAdFlow) clearAdPaymentDraft();
      if (nextMessage) setMessage(nextMessage);
    };

    const schedule = (delay: number) => {
      if (cancelled || finished) return;
      timer = setTimeout(() => {
        void poll();
      }, delay);
    };

    const poll = async () => {
      if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
        finish('timeout', '결제 확인이 지연되고 있어요. 잠시 후 새로고침해주세요.');
        return;
      }
      try {
        // 한 번에 하나의 조회만 진행되도록 await 뒤에 다음 틱을 예약한다.
        const response = await generated.getOrder(orderId, { signal: controller.signal });
        if (response.status !== 200) throw new Error('order lookup failed');
        const order = response.data;
        if (order.status === 'paid') {
          finish('paid');
        } else if (order.status === 'canceled') {
          finish('failed', '결제가 완료되지 않았어요. 다시 시도해주세요.');
        } else {
          // pending이면 다음 폴리 틱까지 계속 대기한다.
          schedule(POLL_INTERVAL_MS);
        }
      } catch {
        // 조회 취소(언마운트/타임아웃) 외의 개별 실패(일시 네트워크 오류 등)는 타임아웃까지 재시도한다.
        if (!controller.signal.aborted) schedule(POLL_INTERVAL_MS);
      }
    };

    // 카드 인증 성공 후 서버 승인을 먼저 요청한다 — 토스 카드 결제는 이 승인 없이는
    // 웹훅 없이 종료되지 않는다(서버의 PG 재검증과 결제 저장+주문 확정 트랜잭션이 동기 처리된다).
    // 네이버페이(KCP)는 결제창 콜백(PC)·모바일 Ret_URL(서버)에서 이미 정산했으므로 생략한다.
    void (async () => {
      try {
        if (provider === 'kcp' || !orderId) {
          // 이미 정산된 흐름 — 폴리만 수행한다.
        } else if (paymentKey) {
          const params = new URLSearchParams(window.location.search);
          const amount = Number(params.get('amount'));
          if (Number.isFinite(amount) && amount > 0) {
            await generated.confirmPayment({ orderId, paymentKey, amount });
          }
        }
      } catch {
        // 승인 호출 실패는 폴리(pending/canceled/timeout)로 평가한다.
      }
      poll();
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [valid, orderId, paymentKey, provider, isAdFlow]);

  if (!valid) {
    return (
      <PageWrap>
        <Title>결제를 완료하지 못했어요</Title>
        <Description>결제 정보가 올바르지 않아요. 다시 신청해주세요.</Description>
        <Actions>
          <Button onClick={() => router.push(isAdFlow ? '/biz/ads' : '/explore')}>
            {isAdFlow ? '광고 관리로 이동' : '다시 신청하기'}
          </Button>
        </Actions>
      </PageWrap>
    );
  }

  return (
    <PageWrap>
      {state === 'checking' && (
        <>
          <Title>결제 확인 중이에요</Title>
          <Description>결제 내역을 확인하고 있어요. 잠시만 기다려주세요.</Description>
        </>
      )}
      {state === 'paid' && (
        <PaidBlock>
          <PaidBadge aria-hidden="true">
            <Image src="/assets/icons/check.svg" alt="" width={28} height={28} />
          </PaidBadge>
          <Title>결제가 완료됐어요</Title>
          <Description>
            {isAdFlow
              ? flow === 'design'
                ? '디자인 상품 주문이 확정됐어요. 담당자가 곧 연락드릴게요.'
                : '광고 계약이 확정됐어요.'
              : '신청이 확정됐어요. 내 신청에서 확인할 수 있어요.'}
          </Description>
          <Actions>
            <Button onClick={() => router.push(isAdFlow ? adHome : '/my/applications')}>
              {isAdFlow ? adHomeLabel : '내 신청 보기'}
            </Button>
          </Actions>
        </PaidBlock>
      )}
      {state === 'failed' && (
        <>
          <Title>결제를 완료하지 못했어요</Title>
          <Description>{message ?? '결제가 완료되지 않았어요.'}</Description>
          <Actions>
            <Button
              onClick={() => router.push(isAdFlow ? adHome : '/my/applications')}
              tone="outline"
            >
              {isAdFlow ? adHomeLabel : '내 신청 보기'}
            </Button>
            <Button onClick={() => router.push(isAdFlow ? adHome : '/explore')}>
              {isAdFlow ? adHomeLabel : '다시 신청하기'}
            </Button>
          </Actions>
        </>
      )}
      {state === 'timeout' && (
        <>
          <Title>결제 확인이 지연되고 있어요</Title>
          <Description>{message}</Description>
          <Actions>
            <Button onClick={() => window.location.reload()}>새로고침</Button>
            <Button
              onClick={() => router.push(isAdFlow ? adHome : '/my/applications')}
              tone="outline"
            >
              {isAdFlow ? adHomeLabel : '내 신청 보기'}
            </Button>
          </Actions>
        </>
      )}
    </PageWrap>
  );
}
