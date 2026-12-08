/** 직업(현재 활동) 유효값 — 온보딩 1단계 드롭다운·프로필·팀원 추천 필터가 같은 목록을 쓴다. */
export const OCCUPATIONS = [
  '초등학생',
  '중학생',
  '고등학생',
  '대학생',
  '대학원생',
  '취업준비생',
  '직장인',
  '프리랜서',
  '일반인',
] as const;

/** 온보딩 1단계 활동 휠 항목 — 나이대가 드러나는 원본 값. onboarding_survey.activity에 그대로 저장한다. */
export const ONBOARDING_ACTIVITIES = [
  '초등학생',
  '중학생',
  '고등학생',
  '대학생',
  '대학원생',
  '취준생',
  '직장인',
] as const;
