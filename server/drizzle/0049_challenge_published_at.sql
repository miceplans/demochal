-- '새 챌린지' 알림을 생성 시각이 아니라 게시 시각 기준으로 판단하기 위한 컬럼.
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "published_at" timestamp;--> statement-breakpoint
-- 이미 게시된 공고는 정확한 게시 시각을 알 수 없어 생성 시각으로 채운다(알림 dedupe로 중복 발송 없음).
UPDATE "challenges" SET "published_at" = "created_at" WHERE "status" IN ('published', 'closed') AND "published_at" IS NULL;
