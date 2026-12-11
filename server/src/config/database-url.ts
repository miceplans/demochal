// RDS가 관리하는 마스터 비밀번호(manage_master_user_password)는 Secrets Manager가
// 주기적으로 로테이션한다. DATABASE_URL에 비밀번호를 박아 두면 로테이션 직후 새 연결이
// 전부 인증에 실패하므로, 배포 환경은 DATABASE_URL에 호스트/DB만 두고 계정은
// DATABASE_USERNAME/DATABASE_PASSWORD로 주입한다. API/워커는 로테이션되지 않는 앱 전용
// 계정(db/app-role.ts), migrate 태스크는 RDS 관리 시크릿의 마스터 계정을 쓴다.
// https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html
export function resolveDatabaseUrl(
  databaseUrl: string,
  username: string | undefined,
  password: string | undefined,
): string {
  if (!username && !password) return databaseUrl;
  if (!username || !password) {
    throw new Error('DATABASE_USERNAME and DATABASE_PASSWORD must be set together');
  }
  const url = new URL(databaseUrl);
  // URL setter는 '%'를 인코딩하지 않으므로 직접 퍼센트 인코딩한 값을 넣는다
  // (pg-connection-string이 decodeURIComponent로 되돌린다).
  url.username = encodeURIComponent(username);
  url.password = encodeURIComponent(password);
  return url.toString();
}
