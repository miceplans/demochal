-- 운영대행 문의에 이메일 항목을 추가한다. 기존 문의에는 값이 없으므로 null을 허용한다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "inquiries" ADD COLUMN IF NOT EXISTS "email" varchar(254);
