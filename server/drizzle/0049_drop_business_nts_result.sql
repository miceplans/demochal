-- 가입 시 국세청 조회를 제거해(#1167) 더 이상 쓰지 않는 기관 국세청 조회 결과 컬럼을 삭제한다.
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "nts_result";
