-- 상세 조회는 challenge_views에만 쌓이고 challenges.view_count는 증가하지 않았다.
-- 카드 조회수 노출·인기순 정렬이 같은 값을 쓰도록 누적 조회 이력으로 view_count를 맞춘다.
UPDATE "challenges" SET "view_count" = (
  SELECT count(*)::integer FROM "challenge_views" WHERE "challenge_views"."challenge_id" = "challenges"."id"
);
