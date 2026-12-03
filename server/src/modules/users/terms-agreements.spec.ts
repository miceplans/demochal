import { describe, expect, it } from 'vitest';
import { needsTermsAgreement } from './terms-agreements.js';

describe('needsTermsAgreement', () => {
  it('requires terms, privacy and the age confirmation for members', () => {
    expect(needsTermsAgreement({ role: 'user', termsAgreements: null })).toBe(true);
    expect(needsTermsAgreement({ role: 'user', termsAgreements: { terms: 't' } })).toBe(true);
    expect(
      needsTermsAgreement({ role: 'user', termsAgreements: { terms: 't', privacy: 'p' } }),
    ).toBe(true);
    expect(
      needsTermsAgreement({
        role: 'user',
        termsAgreements: { terms: 't', privacy: 'p', age14: 'a' },
      }),
    ).toBe(false);
  });

  it('skips business and admin accounts', () => {
    expect(needsTermsAgreement({ role: 'business', termsAgreements: null })).toBe(false);
    expect(needsTermsAgreement({ role: 'admin', termsAgreements: null })).toBe(false);
  });
});
