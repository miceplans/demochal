import { escapeIdentifier, escapeLiteral, type Pool } from 'pg';

type AppRolePool = Pick<Pool, 'connect'>;

/**
 * API/워커 전용 DB 계정을 만들고 권한·비밀번호를 맞춘다(migrate 태스크가 마스터 계정으로 매 배포마다
 * 실행, 멱등). RDS 마스터 비밀번호는 매주 자동 교체되고 교체 이벤트는 실제 변경보다 늦게 오므로,
 * 앱이 마스터 계정을 쓰면 그 사이에 DB 인증(28P01)이 전부 실패한다.
 *
 * rds_iam(IAM 인증)은 쓰지 않는다: PG16은 역할을 만든 계정을 그 역할의 멤버로 자동 등록하므로
 * 마스터까지 rds_iam 멤버가 되어 비밀번호 로그인이 막힌다.
 */
export async function ensureAppRole(
  pool: AppRolePool,
  username: string,
  password: string,
): Promise<void> {
  const role = escapeIdentifier(username);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [username]);
    if (existing.rowCount === 0) await client.query(`CREATE ROLE ${role} LOGIN`);
    // ALTER ROLE은 바인드 파라미터를 받지 않으므로 escapeLiteral로 이스케이프한다.
    await client.query(`ALTER ROLE ${role} LOGIN PASSWORD ${escapeLiteral(password)}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    await client.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
    );
    await client.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
