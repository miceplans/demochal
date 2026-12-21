-- 홍보 메일함(0066) 배포 전에 news@로 들어와 고객지원으로 분류된 대화를 홍보 메일함으로 옮긴다.
-- Idempotent: re-running on an already-migrated database is a no-op.
UPDATE "email_threads" SET "mailbox" = 'promotion'
WHERE "mailbox" = 'support' AND EXISTS (
	SELECT 1 FROM "email_messages"
	WHERE "email_messages"."thread_id" = "email_threads"."id"
		AND "email_messages"."direction" = 'INBOUND'
		AND "email_messages"."to_addresses"::text ~* '(^|[^a-z0-9._%+-])news@semochall\.com'
);
