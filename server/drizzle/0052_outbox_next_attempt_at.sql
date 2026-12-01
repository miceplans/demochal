-- 워커가 직접 처리하는 outbox 이벤트(dispatch)의 클레임 리스·재시도 백오프 시각.
-- NULL이면 즉시 처리 대상. SQS relay 행은 이 컬럼을 쓰지 않는다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "outbox_events" ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp;
