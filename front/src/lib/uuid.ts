const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 서버 리소스 ID(UUID) 형식인지. 형식이 틀린 상세 URL은 조회 없이 404로 응답하는 데 쓴다. */
export function isUuid(id: string): boolean {
  return UUID_PATTERN.test(id);
}
