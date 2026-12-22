import { sql } from 'drizzle-orm';

export const countRows = sql<number>`count(*)::int`;

/** ilike 검색어의 %, _, 역슬래시를 이스케이프해 리터럴 부분 문자열로 매칭한다. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
export const like = (value: string) => `%${escapeLike(value)}%`;

/** 'kim.dev@gmail.com' → 'k***@gmail.com' (local part first char + '***'). */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return `${email.charAt(0)}***`;
  return `${email.charAt(0)}***${email.slice(at)}`;
}

/** '123-45-67890' 또는 '1234567890' → '123-45-*****' (하이픈 유무와 무관하게 앞 5자리만 남긴다). */
export function maskBizNumber(registrationNumber: string): string {
  const digits = registrationNumber.replace(/\D/g, '');
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-*****`;
}

export const formatMonthDay = (date: Date) =>
  `${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;

export const formatMonthDayShort = (date: Date) => `${date.getMonth() + 1}/${date.getDate()}`;
