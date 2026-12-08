-- 공고 수정 시각. 사이트맵 lastmod가 생성 시각(createdAt)에 머물러 수정이 재크롤링 신호로 쓰이지 않던 문제를 고친다.
-- 기존 행은 알려진 가장 늦은 변경 시각(생성·게시)으로 채운다 — 기본값 now()로 두면 전부 마이그레이션 시각이 된다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "updated_at" timestamp;--> statement-breakpoint
UPDATE "challenges" SET "updated_at" = GREATEST("created_at", "published_at") WHERE "updated_at" IS NULL;--> statement-breakpoint
ALTER TABLE "challenges" ALTER COLUMN "updated_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "challenges" ALTER COLUMN "updated_at" SET NOT NULL;
