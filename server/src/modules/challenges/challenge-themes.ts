// 홈 카테고리 아이콘(front `components/categories/challenge-themes.ts`)과 1:1로 대응하는 테마 정의.
// challenges.category 어휘에 없는 테마(운동·금융·생활 등)는 제목 키워드로 공고를 모은다.
// 키워드는 부분 일치라 무관한 단어에 걸리기 쉬운 말은 넣지 않는다(예: '러닝'↔'머신러닝', '주식'↔'주식회사').
export interface ChallengeTheme {
  /** challenges.category에 콤마로 저장된 분야 중 하나라도 일치하면 포함. */
  categories: string[];
  /** 제목에 하나라도 들어 있으면 포함(ILIKE). */
  titleKeywords: string[];
  /**
   * 지정하면 분야가 일치해도 다른 분야가 섞인 공고(예: 'IT/SW,디자인')는 제목에 이 키워드가 있을 때만 포함한다.
   * companions는 함께 있어도 다른 분야로 치지 않는 값.
   */
  strict?: { companions: string[]; titleKeywords: string[] };
}

export const CHALLENGE_THEMES: Record<string, ChallengeTheme> = {
  sports: {
    categories: ['스포츠/e-스포츠'],
    titleKeywords: [
      '운동',
      '체육',
      '스포츠',
      '마라톤',
      '축구',
      '야구',
      '농구',
      '배드민턴',
      '테니스',
      '골프',
      '피트니스',
      '태권도',
    ],
  },
  'startup-career': {
    categories: ['창업/취업', '취업/창업'],
    titleKeywords: ['창업', '취업', '스타트업', '인턴', '채용'],
  },
  'public-social': {
    categories: ['생활/사회'],
    titleKeywords: [
      '공공',
      '사회',
      '봉사',
      '정부',
      '시민',
      '정책',
      '환경',
      'ESG',
      '기후',
      '복지',
      '인권',
      '안전',
      '청렴',
      '통일',
    ],
  },
  it: {
    categories: [
      'IT/과학',
      'IT/SW',
      '과학',
      'IT/AI/데이터',
      '게임/소프트웨어',
      '클라우드/인프라/보안/서버',
    ],
    titleKeywords: [],
  },
  finance: {
    categories: [],
    titleKeywords: [
      '금융',
      '은행',
      '경제',
      '투자',
      '핀테크',
      '보험',
      '증권',
      '회계',
      '재테크',
      '블록체인',
    ],
  },
  design: {
    categories: ['디자인/예술', '디자인', '미술', '만화/캐릭터', '미술/디자인/건축'],
    titleKeywords: [],
    strict: {
      companions: [
        '건축',
        '대외활동',
        '강연/강의',
        '대외활동/강연',
        '해외',
        '글로벌/어린이',
        '대회',
      ],
      titleKeywords: ['디자인', 'design', '미술', '그래픽', '캐릭터', '웹툰', '일러스트', '포스터'],
    },
  },
  'video-photo': {
    categories: ['미디어/콘텐츠', '영상/UCC', '사진', '사진/영상/UCC'],
    titleKeywords: [],
  },
  'planning-idea': {
    categories: ['기획', '네이밍/슬로건', '기획/아이디어', '아이디어/기획'],
    titleKeywords: ['아이디어'],
  },
  literature: { categories: ['문학/학술', '문학', '논문', '문학/수기'], titleKeywords: ['문학'] },
  global: { categories: ['글로벌/어린이', '해외'], titleKeywords: ['해외'] },
  marketing: { categories: ['광고/마케팅', '홍보'], titleKeywords: [] },
  lifestyle: {
    categories: ['생활/사회'],
    titleKeywords: [
      '생활',
      '건강',
      '식품',
      '요리',
      '레시피',
      '여행',
      '관광',
      '반려',
      '육아',
      '음식',
      '푸드',
      '뷰티',
    ],
  },
  // 프론트는 대외활동·강연을 이 테마 하나(대외활동/강연)로 보여준다. lecture는 예전 API 호출용으로 남긴다.
  extracurricular: {
    categories: ['대외활동/강연', '대외활동', '강연/강의', '강연'],
    titleKeywords: ['대외활동', '서포터즈', '강연', '세미나', '특강'],
  },
  lecture: {
    categories: ['대외활동/강연', '강연/강의', '강연'],
    titleKeywords: ['강연', '세미나', '특강'],
  },
};

// 공모전 분야 12개(#1372, front `data/user-design.ts`의 categories)로 바꾸기 전 분야로 저장된 공고도
// 새 분야 필터에 걸리도록, 새 분야 → 함께 찾을 예전 분야 값. 저장된 데이터는 바꾸지 않는다.
export const CATEGORY_ALIASES: Record<string, string[]> = {
  'IT/과학': ['IT/SW', '과학', 'IT/AI/데이터', '게임/소프트웨어', '클라우드/인프라/보안/서버'],
  '기획/아이디어': ['기획', '네이밍/슬로건', '아이디어/기획'],
  '창업/취업': ['취업/창업'],
  '광고/마케팅': ['홍보'],
  '미디어/콘텐츠': ['영상/UCC', '사진', '사진/영상/UCC'],
  '디자인/예술': ['디자인', '미술', '만화/캐릭터', '미술/디자인/건축', '건축', '음악'],
  '문학/학술': ['문학', '논문', '문학/수기'],
  '글로벌/어린이': ['해외'],
  '대외활동/강연': ['대외활동', '강연/강의', '강연'],
};

/** 분야 필터 값에 예전 분야를 더한다(중복 제거). */
export const expandCategoryAliases = (categories: string[]): string[] => [
  ...new Set(categories.flatMap((category) => [category, ...(CATEGORY_ALIASES[category] ?? [])])),
];
