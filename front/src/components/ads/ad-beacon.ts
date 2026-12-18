// 계측 비콘은 useMutation을 쓰지 않는다. 실패가 전역 MutationCache 토스트로
// 방문자에게 노출되면 안 되므로 조용히 버린다.
export function sendAdBeacon(
  send: (id: string, event: { eventId: string }) => Promise<unknown>,
  adId: string,
) {
  void send(adId, { eventId: crypto.randomUUID() }).catch(() => undefined);
}
