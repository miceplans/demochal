-- 챌린지 수상작. 공개 상세의 수상작 섹션과 '관심분야 새 수상작' 알림에 쓴다.
-- Idempotent: re-running on an already-migrated database is a no-op.
CREATE TABLE IF NOT EXISTS "challenge_awards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "challenge_id" uuid NOT NULL REFERENCES "challenges"("id"),
  "rank" varchar(50) NOT NULL,
  "winner_name" varchar(100) NOT NULL,
  "description" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "challenge_awards_challenge_id_idx" ON "challenge_awards" ("challenge_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "challenge_awards_created_at_idx" ON "challenge_awards" ("created_at");
