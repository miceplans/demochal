import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { requiresSemochallPayment, resolveFeePayment } from './challenge-fee-payment.js';

const empty = {
  feeBankName: null,
  feeAccountNumber: null,
  feeAccountHolder: null,
  feePaymentUrl: null,
};

describe('resolveFeePayment', () => {
  it('free challenges always fall back to semochall with no payment info', () => {
    expect(
      resolveFeePayment(0, { feePaymentMethod: 'bank_transfer', feeBankName: '국민' }),
    ).toEqual({ feePaymentMethod: 'semochall', ...empty });
  });

  it.each([undefined, 'semochall'])(
    'rejects a paid challenge without a bank account or link (%s)',
    (feePaymentMethod) => {
      expect(() => resolveFeePayment(10000, { feePaymentMethod })).toThrow(BadRequestException);
    },
  );

  it('keeps only the trimmed bank fields for bank_transfer', () => {
    expect(
      resolveFeePayment(10000, {
        feePaymentMethod: 'bank_transfer',
        feeBankName: ' 국민은행 ',
        feeAccountNumber: '123-456',
        feeAccountHolder: '세모챌',
        feePaymentUrl: 'https://pay.example',
      }),
    ).toEqual({
      feePaymentMethod: 'bank_transfer',
      ...empty,
      feeBankName: '국민은행',
      feeAccountNumber: '123-456',
      feeAccountHolder: '세모챌',
    });
  });

  it('requires every bank field for bank_transfer', () => {
    expect(() =>
      resolveFeePayment(10000, { feePaymentMethod: 'bank_transfer', feeBankName: '국민' }),
    ).toThrow(BadRequestException);
  });

  it('keeps only the url for external_link and requires it', () => {
    expect(
      resolveFeePayment(10000, {
        feePaymentMethod: 'external_link',
        feePaymentUrl: 'https://pay.example',
        feeBankName: '국민',
      }),
    ).toEqual({
      feePaymentMethod: 'external_link',
      ...empty,
      feePaymentUrl: 'https://pay.example',
    });
    expect(() => resolveFeePayment(10000, { feePaymentMethod: 'external_link' })).toThrow(
      BadRequestException,
    );
  });
});

describe('requiresSemochallPayment', () => {
  it('only paid semochall challenges go through Toss', () => {
    expect(requiresSemochallPayment({ price: 1000, feePaymentMethod: 'semochall' })).toBe(true);
    expect(requiresSemochallPayment({ price: 1000, feePaymentMethod: 'bank_transfer' })).toBe(
      false,
    );
    expect(requiresSemochallPayment({ price: 0, feePaymentMethod: 'semochall' })).toBe(false);
  });
});
