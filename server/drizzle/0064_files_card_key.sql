-- 공개 이미지의 카드용 축소본(WebP) 객체 키. null이면 축소본이 없어 원본을 그대로 쓴다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "card_key" text;
