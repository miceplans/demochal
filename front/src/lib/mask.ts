const STAR = '*';

/** 전체를 *로 가립니다. */
export function maskAll(value: string): string {
  return value.replace(/[^\s]/g, STAR);
}

/** 사업자등록번호: '110-81-12345' → '110-81-*****' */
export function maskBizNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 10) return maskAll(value);
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${STAR.repeat(5)}`;
}

/** 성명: '황지영' → '황*영', '김창' → '김*' */
export function maskName(value: string): string {
  if (value.length <= 1) return STAR;
  return `${value[0]}${STAR.repeat(value.length - 2)}${value[value.length - 1]}`;
}
