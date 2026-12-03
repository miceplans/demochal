-- 지원서 제출 시 받은 개인정보 제3자 제공 동의(주최 기관회원에게 신청서 제공) 시각.
-- NULL이면 동의 기록 없음(이 컬럼 도입 전 지원서).
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "applications" ADD COLUMN IF NOT EXISTS "third_party_consented_at" timestamp;
