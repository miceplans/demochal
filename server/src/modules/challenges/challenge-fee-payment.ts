import { BadRequestException } from '@nestjs/common';

/** 참가비 납부 방법 — 세모챌 결제 | 계좌 이체 | 주최 측 결제 링크. */
export const FEE_PAYMENT_METHODS = ['semochall', 'bank_transfer', 'external_link'] as const;
export type FeePaymentMethod = (typeof FEE_PAYMENT_METHODS)[number];

export type FeePaymentInput = {
  feePaymentMethod?: FeePaymentMethod | string | null;
  feeBankName?: string | null;
  feeAccountNumber?: string | null;
  feeAccountHolder?: string | null;
  feePaymentUrl?: string | null;
};

export type FeePaymentColumns = {
  feePaymentMethod: FeePaymentMethod;
  feeBankName: string | null;
  feeAccountNumber: string | null;
  feeAccountHolder: string | null;
  feePaymentUrl: string | null;
};

/**
 * 납부 방법에 맞는 칸만 남기고 나머지는 비운다. 무료(0원)는 받을 돈이 없으니 semochall로 정리한다.
 * 계좌 이체는 은행·계좌번호·예금주가, 결제 링크는 URL이 모두 있어야 한다.
 */
export function resolveFeePayment(price: number, input: FeePaymentInput): FeePaymentColumns {
  const empty = {
    feeBankName: null,
    feeAccountNumber: null,
    feeAccountHolder: null,
    feePaymentUrl: null,
  };
  const method = (input.feePaymentMethod ?? 'semochall') as FeePaymentMethod;
  if (price <= 0 || method === 'semochall') return { feePaymentMethod: 'semochall', ...empty };
  if (method === 'bank_transfer') {
    const feeBankName = input.feeBankName?.trim();
    const feeAccountNumber = input.feeAccountNumber?.trim();
    const feeAccountHolder = input.feeAccountHolder?.trim();
    if (!feeBankName || !feeAccountNumber || !feeAccountHolder) {
      throw new BadRequestException('계좌 이체는 은행명·계좌번호·예금주를 모두 입력해야 합니다.');
    }
    return { feePaymentMethod: method, ...empty, feeBankName, feeAccountNumber, feeAccountHolder };
  }
  const feePaymentUrl = input.feePaymentUrl?.trim();
  if (!feePaymentUrl) throw new BadRequestException('참가비 결제 링크를 입력해야 합니다.');
  return { feePaymentMethod: 'external_link', ...empty, feePaymentUrl };
}

/** 세모챌(Toss) 결제가 필요한 공고인지 — 유료이면서 납부 방법이 semochall일 때만. */
export function requiresSemochallPayment(challenge: {
  price: number;
  feePaymentMethod?: string | null;
}) {
  return challenge.price > 0 && (challenge.feePaymentMethod ?? 'semochall') === 'semochall';
}
