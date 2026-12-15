-- 비즈가 입력한 공모전/기관 홈페이지 링크를 저장한다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "homepage_url" varchar(2048);
