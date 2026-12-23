-- 광고를 하루·일주일(7일)·한 달(30일) 상품으로 판매하기 위해 기간별 가격을 추가한다.
-- 기존 상품은 하루 단가의 6배(일주일)·20배(한 달)로 채운다. 이후 가격은 관리자 화면에서 바꾼다.
-- Idempotent: 이미 값이 있는 행은 건드리지 않는다.
ALTER TABLE "ad_products" ADD COLUMN IF NOT EXISTS "weekly_price" integer DEFAULT 0 NOT NULL;
ALTER TABLE "ad_products" ADD COLUMN IF NOT EXISTS "monthly_price" integer DEFAULT 0 NOT NULL;
UPDATE "ad_products" SET "weekly_price" = "daily_price" * 6 WHERE "weekly_price" = 0;
UPDATE "ad_products" SET "monthly_price" = "daily_price" * 20 WHERE "monthly_price" = 0;
