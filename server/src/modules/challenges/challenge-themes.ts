// 공모전 카테고리 12개(front `components/categories/challenge-themes.ts`)와 대응하는 테마 정의.
// 분야 값만으로 모이지 않는 테마(스포츠·생활 등)는 제목 키워드로도 공고를 모은다.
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
  /**
   * '/'로 나뉜 세부 주제(키 = 화면 라벨, API `topic` 값). 테마에 든 공고를 분야·제목으로 나눈다.
   * 어느 주제에도 안 걸리는 공고(예: 분야가 '광고/마케팅'뿐)는 빠지지 않게 모든 주제에 보여준다.
   * onlyMatched인 주제는 그런 공고를 받지 않는다.
   */
  topics?: Record<string, ChallengeTopic>;
}

export interface ChallengeTopic {
  categories: string[];
  titleKeywords: string[];
  onlyMatched?: boolean;
}

const SPORTS_KEYWORDS = [
  '운동',
  '체육',
  '마라톤',
  '축구',
  '야구',
  '농구',
  '배드민턴',
  '테니스',
  '골프',
  '피트니스',
  '태권도',
];
const LIFE_KEYWORDS = [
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
];
const SOCIAL_KEYWORDS = [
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
];
const FINANCE_KEYWORDS = [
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
];

export const CHALLENGE_THEMES: Record<string, ChallengeTheme> = {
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
    topics: {
      IT: {
        categories: ['IT/SW', 'IT/AI/데이터', '게임/소프트웨어', '클라우드/인프라/보안/서버'],
        titleKeywords: ['AI', 'SW', '소프트웨어', '데이터', '해커톤', '인공지능'],
      },
      과학: { categories: ['과학'], titleKeywords: ['과학', '공학', '발명'] },
    },
  },
  'planning-idea': {
    categories: ['기획', '네이밍/슬로건', '기획/아이디어', '아이디어/기획'],
    titleKeywords: ['아이디어'],
    topics: {
      기획: { categories: ['기획'], titleKeywords: ['기획'] },
      아이디어: {
        categories: ['네이밍/슬로건'],
        titleKeywords: ['아이디어', '네이밍', '슬로건', '제안'],
      },
    },
  },
  'startup-career': {
    categories: ['창업/취업', '취업/창업'],
    titleKeywords: ['창업', '취업', '스타트업', '인턴', '채용'],
    topics: {
      창업: { categories: [], titleKeywords: ['창업', '스타트업'] },
      취업: { categories: [], titleKeywords: ['취업', '인턴', '채용'] },
    },
  },
  marketing: {
    categories: ['광고/마케팅', '홍보'],
    titleKeywords: [],
    topics: {
      광고: { categories: ['홍보'], titleKeywords: ['광고', '홍보'] },
      마케팅: { categories: [], titleKeywords: ['마케팅', '마케터', '브랜딩'] },
    },
  },
  'video-photo': {
    categories: ['미디어/콘텐츠', '영상/UCC', '사진', '사진/영상/UCC'],
    titleKeywords: [],
    topics: {
      미디어: {
        categories: ['사진'],
        titleKeywords: ['영상', '사진', '영화', '미디어'],
      },
      콘텐츠: {
        categories: ['영상/UCC'],
        titleKeywords: ['콘텐츠', '컨텐츠', '크리에이터', '숏폼', '유튜브'],
      },
    },
  },
  design: {
    categories: [
      '디자인/예술',
      '디자인',
      '미술',
      '만화/캐릭터',
      '미술/디자인/건축',
      '건축',
      '음악',
    ],
    titleKeywords: [],
    strict: {
      companions: [
        '대외활동',
        '강연/강의',
        '강연/교육',
        '대외활동/강연',
        '해외',
        '글로벌/어린이',
        '대회',
      ],
      titleKeywords: [
        '디자인',
        'design',
        '미술',
        '그래픽',
        '캐릭터',
        '웹툰',
        '일러스트',
        '포스터',
        '예술',
        '음악',
        '건축',
      ],
    },
    topics: {
      디자인: {
        categories: ['디자인', '건축', '만화/캐릭터'],
        titleKeywords: ['디자인', 'design', '그래픽', '캐릭터', '일러스트', '포스터', '건축'],
      },
      예술: {
        categories: ['미술', '음악', '만화/캐릭터'],
        titleKeywords: ['예술', '미술', '음악', '웹툰', '공예', '작곡'],
      },
    },
  },
  literature: {
    categories: ['문학/학술', '문학', '논문', '문학/수기'],
    titleKeywords: ['문학'],
    topics: {
      문학: {
        categories: ['문학', '문학/수기'],
        titleKeywords: ['문학', '문예', '수필', '소설', '백일장', '수기', '독후감'],
      },
      학술: { categories: ['논문'], titleKeywords: ['학술', '논문', '연구'] },
    },
  },
  sports: {
    categories: ['스포츠/e-스포츠'],
    titleKeywords: ['스포츠', ...SPORTS_KEYWORDS],
    topics: {
      // 제목이 '스포츠'뿐이면 'e스포츠'와 구분되지 않아 키워드로 두지 않고 기본(미분류) 주제로 받는다.
      스포츠: { categories: [], titleKeywords: SPORTS_KEYWORDS },
      'e-스포츠': {
        categories: [],
        titleKeywords: ['e스포츠', 'e-스포츠', 'e 스포츠', '이스포츠', 'esports', '게임'],
        onlyMatched: true,
      },
    },
  },
  // 사회/공공·금융 테마를 합쳤다.
  lifestyle: {
    categories: ['생활/사회'],
    titleKeywords: [...LIFE_KEYWORDS, ...SOCIAL_KEYWORDS, ...FINANCE_KEYWORDS],
    topics: {
      생활: { categories: [], titleKeywords: LIFE_KEYWORDS },
      사회: { categories: [], titleKeywords: [...SOCIAL_KEYWORDS, ...FINANCE_KEYWORDS] },
    },
  },
  global: {
    categories: ['글로벌/어린이', '해외'],
    titleKeywords: ['해외', '글로벌', '어린이'],
    topics: {
      글로벌: { categories: ['해외'], titleKeywords: ['해외', '글로벌', '국제'] },
      어린이: { categories: [], titleKeywords: ['어린이', '초등', '유아', '아동', '키즈'] },
    },
  },
  // '대외활동/강연'은 두 테마가 합쳐져 있던 동안 저장된 값이라 양쪽에 모두 넣는다.
  extracurricular: {
    categories: ['대외활동', '대외활동/강연'],
    titleKeywords: ['대외활동', '서포터즈'],
  },
  lecture: {
    categories: ['강연/교육', '대외활동/강연', '강연/강의', '강연', '강연/멘토링/세미나'],
    titleKeywords: ['강연', '세미나', '특강'],
    topics: {
      강연: {
        categories: ['강연', '강연/멘토링/세미나'],
        titleKeywords: ['강연', '세미나', '특강', '컨퍼런스', '포럼', '토크'],
      },
      교육: {
        categories: [],
        titleKeywords: ['교육', '강의', '부트캠프', '아카데미', '과정', '스쿨', '캠프'],
      },
    },
  },
  // 아래 둘은 lifestyle로 합쳐져 화면에 없다. 배포 중 예전 화면이 보내는 요청용으로만 남긴다.
  'public-social': { categories: ['생활/사회'], titleKeywords: SOCIAL_KEYWORDS },
  finance: { categories: [], titleKeywords: FINANCE_KEYWORDS },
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
  대외활동: ['대외활동/강연'],
  '강연/교육': ['대외활동/강연', '강연/강의', '강연', '강연/멘토링/세미나'],
};

/** 분야 필터 값에 예전 분야를 더한다(중복 제거). */
export const expandCategoryAliases = (categories: string[]): string[] => [
  ...new Set(categories.flatMap((category) => [category, ...(CATEGORY_ALIASES[category] ?? [])])),
];
