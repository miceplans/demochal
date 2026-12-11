import { config as loadDotenv } from 'dotenv';
import { resolveDatabaseUrl } from './database-url.js';

// No-op when env vars are injected directly (e.g. the Docker Compose migrate
// service passes DATABASE_URL explicitly).
loadDotenv({ quiet: true });

export interface MigrationEnv {
  databaseUrl: string;
  databaseSslCaPath?: string;
  /** API/워커 전용 DB 계정(배포 환경 전용, db/app-role.ts). */
  appRole?: { username: string; password: string };
}

// The migration entry point is intentionally restricted to DATABASE_URL (plus the
// optional DATABASE_USERNAME/DATABASE_PASSWORD override, see ./database-url.ts),
// so migration code resolves its own minimal env instead of importing the
// shared ./env.js config, which pulls in the full application secret set
// (JWT_SECRET, OAuth keys, ...) and throws when they are absent.
export function resolveMigrationEnv(source: NodeJS.ProcessEnv = process.env): MigrationEnv {
  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must be set to run migrations');
  }
  const username = source.APP_DATABASE_USERNAME;
  const password = source.APP_DATABASE_PASSWORD;
  if (Boolean(username) !== Boolean(password)) {
    throw new Error('APP_DATABASE_USERNAME and APP_DATABASE_PASSWORD must be set together');
  }
  return {
    databaseUrl: resolveDatabaseUrl(
      databaseUrl,
      source.DATABASE_USERNAME,
      source.DATABASE_PASSWORD,
    ),
    databaseSslCaPath: source.DATABASE_SSL_CA_PATH || undefined,
    ...(username && password ? { appRole: { username, password } } : {}),
  };
}
