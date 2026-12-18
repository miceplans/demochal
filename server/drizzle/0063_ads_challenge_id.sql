-- 홈 AI 추천 맨 앞 광고(recommend)가 노출할 공모전을 광고에 연결한다. 이미지 배너 광고는 null.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "ads" ADD COLUMN IF NOT EXISTS "challenge_id" uuid REFERENCES "challenges"("id");
CREATE INDEX IF NOT EXISTS "ads_challenge_id_idx" ON "ads" ("challenge_id");
