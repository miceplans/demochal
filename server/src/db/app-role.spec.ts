import { describe, expect, it, vi } from 'vitest';
import { ensureAppRole } from './app-role.js';

function createPool(roleExists: boolean) {
  const query = vi.fn(async (sql: string) => ({
    rowCount: sql.startsWith('SELECT') && roleExists ? 1 : 0,
  }));
  const release = vi.fn();
  const pool = { connect: async () => ({ query, release }) } as unknown as Parameters<
    typeof ensureAppRole
  >[0];
  return { pool, query, release, statements: () => query.mock.calls.map(([sql]) => sql) };
}

describe('ensureAppRole', () => {
  it('creates the role with DML privileges only', async () => {
    const { pool, statements, release } = createPool(false);
    await ensureAppRole(pool, 'semochal_app', 'secret');

    expect(statements()).toContain('CREATE ROLE "semochal_app" LOGIN');
    expect(statements()).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "semochal_app"',
    );
    expect(statements().join('\n')).not.toMatch(/rds_iam|SUPERUSER|GRANT ALL/);
    expect(statements().at(-1)).toBe('COMMIT');
    expect(release).toHaveBeenCalledOnce();
  });

  it('is idempotent and escapes the password', async () => {
    const { pool, statements } = createPool(true);
    await ensureAppRole(pool, 'semochal_app', "a'b");

    expect(statements().some((sql) => sql.startsWith('CREATE ROLE'))).toBe(false);
    expect(statements()).toContain(`ALTER ROLE "semochal_app" LOGIN PASSWORD 'a''b'`);
  });

  it('rolls back and rethrows so a failed grant fails the deployment', async () => {
    const { pool, query, statements, release } = createPool(true);
    query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('GRANT')) throw new Error('permission denied');
      return { rowCount: 1 };
    });

    await expect(ensureAppRole(pool, 'semochal_app', 'x')).rejects.toThrow('permission denied');
    expect(statements().at(-1)).toBe('ROLLBACK');
    expect(release).toHaveBeenCalledOnce();
  });
});
