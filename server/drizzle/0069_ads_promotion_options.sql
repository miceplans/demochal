-- 광고 신청에 SNS 홍보(인스타그램·페이스북)·블로그 홍보 옵션을 추가한다. 기존 광고는 모두 미구매(false)다.
ALTER TABLE "ads" ADD COLUMN IF NOT EXISTS "sns_promotion" boolean DEFAULT false NOT NULL;
ALTER TABLE "ads" ADD COLUMN IF NOT EXISTS "blog_promotion" boolean DEFAULT false NOT NULL;
