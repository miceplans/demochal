-- 사용자 직업(현재 활동). 청소년 | 대학생 | 대학원생 | 취업준비생 | 직장인 | 프리랜서 | 일반인, null이면 미입력.
-- 온보딩 1단계 선택값을 저장하고, 팀원 추천 페이지의 직업 필터에 쓴다.
-- Idempotent: re-running on an already-migrated database is a no-op.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "occupation" varchar(20);
