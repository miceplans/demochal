-- 참가비 납부 방법. semochall(무료·기존 Toss 결제 공고) | bank_transfer(계좌 이체) | external_link(주최 측 결제 링크).
-- 새 유료 공고는 계좌·링크만 받고, 신청은 결제 없이 바로 접수되며 상세·신청 화면에 납부 안내만 보여준다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_payment_method" varchar(20) DEFAULT 'semochall' NOT NULL;
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_bank_name" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_account_number" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_account_holder" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_payment_url" varchar(2048);
