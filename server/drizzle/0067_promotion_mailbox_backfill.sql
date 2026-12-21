-- 홍보 메일함(0066) 배포 전에 news@로 들어와 고객지원으로 분류된 대화를 홍보 메일함으로 옮긴다.
-- 실제 수신 주소(envelope)는 저장돼 있지 않아 To 헤더로 판단한다. news@ 수신을 켠 2026-12-21(UTC) 이후 메일만
-- 대상으로 해, 그전에 To 헤더에만 news@를 적어 help@로 온 메일은 건드리지 않는다.
-- Idempotent: re-running on an already-migrated database is a no-op.
UPDATE "email_threads" SET "mailbox" = 'promotion'
WHERE "mailbox" = 'support' AND EXISTS (
	SELECT 1 FROM "email_messages"
	WHERE "email_messages"."thread_id" = "email_threads"."id"
		AND "email_messages"."direction" = 'INBOUND'
		AND "email_messages"."created_at" >= '2026-12-21 00:00:00'
		AND "email_messages"."to_addresses"::text ~* '(^|[^a-z0-9._%+-])news@semochall\.com'
);
