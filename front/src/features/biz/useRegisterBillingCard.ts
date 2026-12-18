'use client';

import { useState } from 'react';
import { generated } from '@semochal/api-client';
import { useToast } from '@/components/common/Toast';
import { requestTossBillingAuth } from '@/lib/payments';
import {
  PAYMENTS_DISABLED_DESCRIPTION,
  PAYMENTS_DISABLED_TITLE,
  PAYMENTS_ENABLED,
} from '@/lib/payments-gate';
import { apiErrorMessage } from '@/lib/api-error';

/**
 * 결제수단(카드) 등록 — 토스 빌링 인증창을 연다. 성공 시 /biz/billing/auth/success로
 * authKey와 함께 리다이렉트된다. 결제 화면과 대시보드가 같은 흐름을 쓴다.
 */
export function useRegisterBillingCard() {
  const toast = useToast();
  const [registering, setRegistering] = useState(false);
  const register = async () => {
    if (!PAYMENTS_ENABLED) {
      toast.error(PAYMENTS_DISABLED_TITLE, PAYMENTS_DISABLED_DESCRIPTION);
      return;
    }
    setRegistering(true);
    try {
      const { data } = await generated.getBillingCustomerKey();
      const started = await requestTossBillingAuth(data.customerKey);
      if (!started) {
        toast.error(
          '카드 등록을 시작할 수 없어요',
          'NEXT_PUBLIC_TOSS_CLIENT_KEY가 설정되지 않았어요',
        );
      }
    } catch (error) {
      toast.error(
        '카드 등록을 시작하지 못했어요',
        apiErrorMessage(error, '잠시 후 다시 시도해주세요'),
      );
    } finally {
      setRegistering(false);
    }
  };
  return { register, registering };
}
