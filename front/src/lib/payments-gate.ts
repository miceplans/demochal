// 새 결제 시작을 막는 클라이언트 스위치. NEXT_PUBLIC_PAYMENTS_ENABLED가 'true'가 아니면(기본)
// 결제창을 열기 전에 안내만 띄운다. 서버도 PAYMENTS_ENABLED=false면 승인 엔드포인트를 503으로 막는다.
// 결제수단(토스·KCP·네이버페이·빌링)별 스위치는 두지 않는다 — 이 값 하나로 전부 열고 닫는다.
export const PAYMENTS_ENABLED = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true';

/** biz 단건 결제(requestKcpNaverPayPayment) 가능 여부. */
export function isBizPaymentEnabled(): boolean {
  return PAYMENTS_ENABLED;
}

export const PAYMENTS_DISABLED_TITLE = '결제 기능을 일시 중단했어요';
export const PAYMENTS_DISABLED_DESCRIPTION = '잠시 후 다시 이용해 주세요';
