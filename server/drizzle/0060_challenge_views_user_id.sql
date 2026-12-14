-- 로그인 사용자의 공모전 조회 이력을 AI 추천에 반영하기 위해 user_id를 추가한다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "challenge_views" ADD COLUMN IF NOT EXISTS "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "challenge_views_user_created_idx" ON "challenge_views" ("user_id", "created_at");
