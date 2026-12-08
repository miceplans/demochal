-- 직업 '청소년'을 초등학생 | 중학생 | 고등학생으로 나눈다. 기존 '청소년' 값은 학년을 알 수 없으므로
-- 미입력(null)으로 되돌려, 사용자가 프로필에서 다시 고르게 한다. 온보딩 설문 jsonb의 같은 값도 지운다.
-- Idempotent: re-running on an already-migrated database is a no-op.
UPDATE "users" SET "occupation" = NULL WHERE "occupation" = '청소년';--> statement-breakpoint
UPDATE "users" SET "onboarding_survey" = "onboarding_survey" - 'occupation' WHERE "onboarding_survey" ->> 'occupation' = '청소년';
