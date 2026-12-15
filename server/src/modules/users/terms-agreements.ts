/**
 * 약관 동의 키. `users.terms_agreements`에 키 → 동의 시각(ISO)으로 저장한다.
 * - terms: 이용약관
 * - privacy: 개인정보 동의(일반회원은 개인정보 수집·이용 동의, 기관 가입은 개인정보처리방침)
 * - business: 기관회원 정보 수집·이용 동의(기관 가입 전용)
 * - marketing: 마케팅 정보 수신 동의(선택)
 * - age14: 만 14세 이상 확인(일반회원 필수 — 만 14세 미만은 가입을 받지 않는다)
 */
export const TERMS_KEYS = ['terms', 'privacy', 'business', 'marketing', 'age14'] as const;
export type TermsKey = (typeof TERMS_KEYS)[number];

/** 일반회원이 가입 동의 화면에서 제출할 수 있는 키. */
export const MEMBER_TERMS_KEYS = ['terms', 'privacy', 'marketing', 'age14'] as const;
/** 기관 등록 전에 반드시 동의해야 하는 키(비즈 가입 1단계와 같다). */
export const BUSINESS_TERMS_KEYS = ['terms', 'privacy', 'business'] as const;
export type BusinessTermsKey = (typeof BUSINESS_TERMS_KEYS)[number];

/** 서비스 이용 전에 반드시 동의해야 하는 키. */
export const REQUIRED_MEMBER_TERMS_KEYS = ['terms', 'privacy', 'age14'] as const;

/**
 * 일반회원이 필수 약관에 아직 동의하지 않았는지. 기관·관리자 계정은 기관 가입 화면에서
 * 동의를 받거나 대상이 아니므로 제외한다.
 */
export function needsTermsAgreement(user: { role?: string | null; termsAgreements?: unknown }) {
  if (user.role === 'business' || user.role === 'admin') return false;
  const agreed =
    user.termsAgreements && typeof user.termsAgreements === 'object'
      ? (user.termsAgreements as Record<string, unknown>)
      : {};
  return REQUIRED_MEMBER_TERMS_KEYS.some((key) => typeof agreed[key] !== 'string');
}
