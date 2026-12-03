-- 참가비 납부 방법. semochall(세모챌 결제) | bank_transfer(계좌 이체) | external_link(주최 측 결제 링크).
-- 계좌·링크 방식은 세모챌 결제 없이 신청이 바로 접수되고, 상세·신청 화면에 납부 안내만 보여준다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_payment_method" varchar(20) DEFAULT 'semochall' NOT NULL;
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_bank_name" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_account_number" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_account_holder" varchar(50);
ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "fee_payment_url" varchar(2048);
