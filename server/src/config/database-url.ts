// 운영 RDS는 마스터 비밀번호를 RDS 관리형 시크릿(rds!db-…)이 7일마다 자동 교체한다.
// 비밀번호를 DATABASE_URL에 박아두면 교체 직후 28P01(password authentication failed)로
// 전 API가 500이 되므로, ECS는 관리형 시크릿의 password 키를 DATABASE_PASSWORD로 따로
// 주입하고 여기서 URL의 비밀번호를 덮어쓴다(pg는 connectionString이 개별 password
// 옵션보다 우선하므로 URL 자체를 바꿔야 한다).
export function resolveDatabaseUrl(databaseUrl: string, password?: string): string {
  if (!password) return databaseUrl;
  const url = new URL(databaseUrl);
  url.password = encodeURIComponent(password);
  return url.toString();
}
