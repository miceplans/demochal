-- 프로필 비공개 설정: 켠 사용자는 팀원 찾기 목록·추천에서 제외한다. 기존·신규 사용자 모두 공개(false)가 기본.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "profile_private" boolean DEFAULT false NOT NULL;
