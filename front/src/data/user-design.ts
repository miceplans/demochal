// 유저 화면 공용 상수(분류·선택지)와 카드 타입. contests/desktopContests/teams 배열은
// 관리자 광고 지면 미리보기(AdminAdPricingScreen)의 자리 채움 카드로만 쓴다 — 사용자 화면에 노출하지 않는다.
// 분류 값은 서버 DTO enum과 1:1 — api-client 공개 타입에서 파생해 폼/필터가 캐스트 없이 쓸 수 있다.
import type { generated } from '@semochal/api-client';

export type Contest = {
  id: string;
  /** 공개 상세 주소용 순번. 응답에 없으면 id로 연결한다. */
  publicNo?: number;
  title: string;
  category: string;
  days: number;
  /** 마감일이 지난 챌린지. true면 카드에 '마감된 공고입니다.'를 표시한다. */
  closed?: boolean;
  /** 팀 모집 수. 알 수 없으면(API 추천 등) 생략하고 카드에서 배지를 숨긴다. */
  teams?: number;
  /** 공개 포스터 URL. 없으면 기본 회색 영역만 보인다. */
  posterUrl?: string | null;
  /** 카드 썸네일 URL — 업로더가 포스터에서 지정한 영역. 없으면 posterUrl로 폰백. */
  thumbnailUrl?: string | null;
  /** 총상금(만원). 없으면 카드에서 금액을 숨긴다. */
  prizeAmount?: number | null;
  /** 누적 조회수. 응답에 없으면 카드에서 숨긴다. */
  viewCount?: number;
  /** 하트(북마크) 수. 응답에 없으면 카드에서 숨긴다. */
  likeCount?: number;
};
export const contests: Contest[] = [
  { id: 'contest-1', title: '2025 공공데이터 활용 대회', category: 'IT/SW', days: 7, teams: 3 },
  { id: 'contest-2', title: '청년 창업 아이디어 챌린지', category: '창업', days: 12, teams: 5 },
  { id: 'contest-3', title: '글로벌 스타트업 챌린지', category: '창업', days: 20, teams: 2 },
  { id: 'contest-4', title: 'AI 이미지 인식 해커톤', category: 'IT/SW', days: 9, teams: 4 },
  { id: 'contest-5', title: '디자인 씽킹 해커톤', category: '디자인', days: 7, teams: 1 },
  { id: 'contest-6', title: '빅데이터 분석 경진대회', category: 'IT/SW', days: 7, teams: 3 },
  { id: 'contest-7', title: '숏폼 영상 크리에이터 챌린지', category: '영상', days: 12, teams: 2 },
  { id: 'contest-8', title: 'SNS 마케팅 아이디어 챌린지', category: '마케팅', days: 5, teams: 4 },
];
export const desktopContests = Array.from({ length: 8 }, (_, i) => ({
  ...contests[0],
  id: `contest-${i + 1}`,
}));
// 팀 모집글 커버는 해당 챌린지 포스터를 쓴다(챌린지 상세 contestDetail.poster와 동일 목 이미지).
const mockChallengePoster = '/mock/mock-poster.png';
export type Team = {
  id: string;
  name: string;
  challenge: string;
  poster: string;
  members: string;
  joined: number;
  capacity: number;
  filledRoles: string[];
  recruitingRoles: string[];
};
export const teams: Team[] = [
  {
    id: 'team-1',
    name: '프로젝트팀 A',
    poster: mockChallengePoster,
    challenge: 'OO챌린지',
    members: '2/4명 참여중',
    joined: 2,
    capacity: 4,
    filledRoles: ['기획', '프론트엔드'],
    recruitingRoles: ['백엔드', '디자이너'],
  },
  {
    id: 'team-2',
    name: '프로젝트팀 B',
    poster: mockChallengePoster,
    challenge: 'AI 해커톤',
    members: '3/5명 참여중',
    joined: 3,
    capacity: 5,
    filledRoles: ['기획', '프론트엔드'],
    recruitingRoles: ['백엔드', '디자이너'],
  },
  {
    id: 'team-3',
    name: '프로젝트팀 C',
    poster: mockChallengePoster,
    challenge: '공공데이터 챌린지',
    members: '1/4명 참여중',
    joined: 1,
    capacity: 4,
    filledRoles: ['기획', '디자이너'],
    recruitingRoles: ['백엔드', '프론트엔드'],
  },
  {
    id: 'team-4',
    name: '프로젝트팀 D',
    poster: mockChallengePoster,
    challenge: '청년 창업 챌린지',
    members: '2/5명 참여중',
    joined: 2,
    capacity: 5,
    filledRoles: ['기획', '백엔드'],
    recruitingRoles: ['프론트엔드', '디자이너'],
  },
];
// 공모전 분야(탐색 필터·공고 등록 공통). 예전 분야로 저장된 공고는 서버 CATEGORY_ALIASES가 새 분야 필터에 묶는다.
export const categories = [
  'IT/과학',
  '기획/아이디어',
  '창업/취업',
  '광고/마케팅',
  '미디어/콘텐츠',
  '디자인/예술',
  '문학/학술',
  '스포츠/e-스포츠',
  '생활/사회',
  '글로벌/어린이',
  '대외활동',
  '강연/교육',
];
export const challengeTargets: NonNullable<generated.UpdateChallengeMutationBody['targets']> = [
  '제한없음',
  '어린이',
  '초등학생',
  '중학생',
  '고등학생',
  '대학생',
  '대학원생',
  '일반인',
  '기업',
  '기타',
];
export const organizerTypes: NonNullable<generated.UpdateChallengeMutationBody['organizerType']>[] =
  [
    '중앙정부/기관',
    '대기업',
    '외국계기업',
    '학교/재단/협회',
    '학회/비영리단체',
    '진흥원',
    '언론',
    '지방자치단체',
    '중소/벤처기업',
    '기타',
  ];
// 직업(현재 활동) — 온보딩 1단계·프로필 편집·팀원 추천 필터가 같은 목록을 쓴다(서버 users.occupation 유효값).
export const occupations: NonNullable<generated.SaveOnboardingSurveyMutationBody['occupation']>[] =
  [
    '초등학생',
    '중학생',
    '고등학생',
    '대학생',
    '대학원생',
    '취업준비생',
    '직장인',
    '프리랜서',
    '일반인',
  ];
export const roles = [
  '프론트엔드',
  '백엔드',
  '풀스택',
  '모바일',
  '디자이너',
  '기획자',
  '데이터/AI',
  '마케터',
  '영상/콘텐츠',
  '기타',
];
// 팀 탐색 지역 필터 — 도 단위로 묶고, 팀에 저장된 지역명(시·도 자유 입력)을 members로 매칭한다.
export const regionGroups = [
  { label: '서울', members: ['서울'] },
  { label: '경기/인천', members: ['경기', '인천'] },
  { label: '강원', members: ['강원'] },
  { label: '충청', members: ['대전', '세종', '충북', '충남', '충청'] },
  { label: '전라', members: ['광주', '전북', '전남', '전라'] },
  { label: '경상', members: ['부산', '대구', '울산', '경북', '경남', '경상'] },
  { label: '제주', members: ['제주'] },
];

// 스킬 선택지 — 직무와 관계없이 고를 수 있게 일반 도구를 먼저 둔다. 여러 개를 콤마로 묶어 보내므로 이름에 콤마를 쓰지 않는다.
export const skillCatalog = [
  // 문서·협업
  'PowerPoint',
  'Excel',
  'Word',
  '한글(HWP)',
  'Google Docs',
  'Google Sheets',
  'Notion',
  'Slack',
  'Miro',
  // AI
  'ChatGPT',
  'Claude',
  'Gemini',
  'Midjourney',
  // 디자인·영상·음악
  'Canva',
  '미리캔버스',
  'Photoshop',
  'Illustrator',
  'InDesign',
  'Lightroom',
  'Figma',
  'Premiere Pro',
  'After Effects',
  'Final Cut Pro',
  'DaVinci Resolve',
  'CapCut',
  'Logic Pro',
  // 마케팅·데이터 분석
  'Google Analytics',
  'Meta 광고 관리자',
  'Tableau',
  'Power BI',
  'SPSS',
  'R',
  // 건축·3D·제조
  'AutoCAD',
  'SketchUp',
  'Rhino',
  'Revit',
  'SolidWorks',
  'Blender',
  // 개발
  'React',
  'TypeScript',
  'JavaScript',
  'Next.js',
  'Vue',
  'Node.js',
  'Python',
  'Java',
  'Kotlin',
  'Swift',
  'Go',
  'Django',
  'Spring',
  'Express',
  'GraphQL',
  'AWS',
  'Docker',
  'Kubernetes',
  'Git',
  'MySQL',
  'PostgreSQL',
  'MongoDB',
  'TensorFlow',
  'Pandas',
  'Flutter',
  'Unity',
];
// '선호 역할'/'참가 대상' 칩 그룹은 저장·활용하는 서버 기능이 없어(추천·알림이 쓰지 않음) 제거했다.
// 관심사는 서버 users.interests(GET/PUT /interests)에 저장되는 '챌린지 분야'만 받는다.
export const notificationSettings = [
  {
    title: '팀매칭 알림',
    rows: [
      ['applicant', '새 지원자 알림', '내 모집글에 새로운 지원이 들어오면 알려드려요'],
      ['result', '지원 수락/거절 알림', '내가 지원한 팀의 수락/거절 결과를 알려드려요'],
      ['invite', '팀 초대 알림', '다른 팀에서 나를 초대하면 알려드려요'],
      ['invite_result', '초대 수락/거절 알림', '내가 본 팀 초대의 수락/거절 결과를 알려드려요'],
    ],
  },
  {
    title: '챌린지 알림',
    rows: [
      // 스캐너(ChallengeNotificationScanService)가 deadline 타입을 1회 생성한다 — D-7
      // 1회 정책(Issue #327)과 카피를 맞췄다.
      ['deadline', '마감 임박 알림', '북마크한 챌린지 마감 7일 전에 알려드려요'],
      [
        'challenge',
        '관심분야 새 챌린지 알림',
        '관심분야 새 챌린지와 북마크 챌린지 접수 시작을 알려드려요',
      ],
      // 워커 스캔이 관심분야 챌린지에 새 수상작이 등록되면 챌린지당 1회 만든다(설정 키 award).
      ['award', '관심분야 새 수상작 알림', '관심분야 챌린지의 수상작이 발표되면 알려드려요'],
    ],
  },
];
