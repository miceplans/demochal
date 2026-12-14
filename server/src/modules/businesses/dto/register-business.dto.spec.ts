import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { RegisterBusinessDto } from './register-business.dto.js';

describe('RegisterBusinessDto', () => {
  it.each([
    { type: '기업', registrationNumber: '123' },
    { type: '기업', registrationNumber: 'abcdefghij' },
    { type: 'other' },
  ])('rejects malformed input %#', (value) => {
    expect(validateSync(plainToInstance(RegisterBusinessDto, value))).not.toHaveLength(0);
  });
  it.each(['학교', '공공기관', '비영리', '협회'])('accepts %s without a number', (type) => {
    expect(validateSync(plainToInstance(RegisterBusinessDto, { type }))).toHaveLength(0);
  });

  it.each(['학교', '공공기관'])('accepts %s with an optional 10-digit number', (type) => {
    expect(
      validateSync(
        plainToInstance(RegisterBusinessDto, { type, registrationNumber: '1234567890' }),
      ),
    ).toHaveLength(0);
  });

  it('accepts business term agreements and rejects member-only keys', () => {
    expect(
      validateSync(
        plainToInstance(RegisterBusinessDto, {
          type: '학교',
          agreements: ['terms', 'privacy', 'business'],
        }),
      ),
    ).toHaveLength(0);
    expect(
      validateSync(plainToInstance(RegisterBusinessDto, { type: '학교', agreements: ['age14'] })),
    ).not.toHaveLength(0);
  });
});
