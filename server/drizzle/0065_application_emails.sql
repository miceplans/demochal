-- 주최자가 접수 마감 후 지원자에게 보내는 결과 메일. 지원자 한 명당 한 행이며 발송 상태를 함께 기록한다.
-- 이메일 주소와 이름은 저장하지 않고 워커가 발송 시점에 users에서 읽는다.
-- Idempotent: re-running on an already-migrated database is a no-op.
CREATE TABLE IF NOT EXISTS "application_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL REFERENCES "applications"("id"),
	"request_id" uuid NOT NULL,
	"sent_by_user_id" uuid NOT NULL REFERENCES "users"("id"),
	"subject" varchar(150) NOT NULL,
	"body" text NOT NULL,
	"result" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'queued' NOT NULL,
	"claimed_at" timestamp,
	"sent_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "application_emails_request_application_unique" ON "application_emails" USING btree ("request_id","application_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "application_emails_application_id_idx" ON "application_emails" USING btree ("application_id");
