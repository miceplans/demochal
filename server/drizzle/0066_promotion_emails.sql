-- 메일 스레드를 받은 주소별로 나눈다: support(help@) | promotion(news@). 기존 스레드는 모두 고객지원이다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "email_threads" ADD COLUMN IF NOT EXISTS "mailbox" varchar(20) DEFAULT 'support' NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_threads_mailbox_updated_at_idx" ON "email_threads" USING btree ("mailbox","updated_at");
--> statement-breakpoint
-- 홍보 메일 발송 기록. 주소(소문자)당 한 행만 허용해 같은 사람에게 두 번 보내지 않는다.
CREATE TABLE IF NOT EXISTS "promotion_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_email" varchar(320) NOT NULL,
	"theme" varchar(50) NOT NULL,
	"message_id" uuid REFERENCES "email_messages"("id"),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "promotion_emails_recipient_email_unique" ON "promotion_emails" USING btree ("recipient_email");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "promotion_emails_message_id_idx" ON "promotion_emails" USING btree ("message_id");
