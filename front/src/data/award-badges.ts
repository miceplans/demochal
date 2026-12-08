// 수상·활동 이미지 뱃지 카탈로그. 사용자가 증명 파일과 함께 인증을 요청하고(certificates),
// 관리자가 승인하면 라벨이 users.badges에 들어가 이미지 뱃지로 보인다.
// 라벨은 서버 `modules/users/award-badges.ts`(AWARD_BADGE_LABELS)와 같아야 한다.
export type AwardBadge = {
  label: string;
  /** 메달 이미지. 아직 없는 뱃지는 텍스트 태그로 보인다. */
  image?: string;
  /** 인증 요청 시 certificates.category 값 */
  category: 'award' | 'participation';
};

export type AwardBadgeGroup = { group: string; badges: AwardBadge[] };

const image = (slug: string) => `/assets/badges/${slug}.webp`;

export const AWARD_BADGE_GROUPS: AwardBadgeGroup[] = [
  {
    group: '수여기관',
    badges: [
      { label: '대통령상', image: image('presidential'), category: 'award' },
      { label: '국무총리상', image: image('prime-minister'), category: 'award' },
      { label: '장관상', image: image('minister'), category: 'award' },
      { label: '시·도지사상', image: image('governor'), category: 'award' },
    ],
  },
  {
    group: '수상 등급',
    badges: [
      { label: '대상', image: image('grand-prize'), category: 'award' },
      { label: '최우수상', image: image('top-excellence'), category: 'award' },
      { label: '우수상', image: image('excellence'), category: 'award' },
      { label: '장려상', image: image('encouragement'), category: 'award' },
      { label: '금상', image: image('gold'), category: 'award' },
      { label: '은상', image: image('silver'), category: 'award' },
      { label: '동상', image: image('bronze'), category: 'award' },
    ],
  },
  {
    group: '특별상',
    badges: [
      { label: '관객상', image: image('audience'), category: 'award' },
      { label: '심사위원 특별상', image: image('jury-special'), category: 'award' },
      { label: 'MVP', image: image('mvp'), category: 'award' },
    ],
  },
  {
    group: '진출·선정',
    badges: [
      { label: '본선 진출', image: image('main-round'), category: 'participation' },
      { label: '결선 진출', image: image('final-round'), category: 'participation' },
      { label: '전시 선정', image: image('exhibition'), category: 'participation' },
      { label: '공식 상영', image: image('screening'), category: 'participation' },
    ],
  },
  {
    group: '활동',
    badges: [
      { label: '완주', image: image('completion'), category: 'participation' },
      { label: '10회 참가', image: image('participation-10'), category: 'participation' },
    ],
  },
];

const byLabel = new Map(
  AWARD_BADGE_GROUPS.flatMap(({ badges }) => badges.map((badge) => [badge.label, badge] as const)),
);

// 일반 인증 분류(`certificateBadges`: 자격증·수료증·어학성적·수상경력)의 메달 이미지.
// 수상·활동 카탈로그(서버 AWARD_BADGE_LABELS)와는 별개지만, 승인되면 같은 메달 모양으로 보인다.
export const CERTIFICATE_BADGE_IMAGES = new Map<string, string>([
  ['자격증', image('license')],
  ['수료증', image('completion-cert')],
  ['어학성적', image('language')],
  ['수상경력', image('award-career')],
]);

/** 메달 이미지가 있는 뱃지만 이미지로 렌더한다. */
export function awardBadgeImage(label: string | undefined): string | undefined {
  if (!label) return undefined;
  return findAwardBadge(label)?.image ?? CERTIFICATE_BADGE_IMAGES.get(label);
}

export function findAwardBadge(label: string | undefined): AwardBadge | undefined {
  return label ? byLabel.get(label) : undefined;
}
