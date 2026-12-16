import { CATEGORY_ALIASES, CHALLENGE_THEMES } from './challenge-themes.js';

// AI 추천: 사용자가 최근 본 공모전 10개만 분석해 비슷한 공모전을 고른다(외부 AI 호출 없음).
// 공고마다 분야·제목 주제·태그·제목 단어·대상을 특징으로 뽑고, 흔한 특징(예: 대부분의 공고에 붙은
// '대외활동')은 낮게, 드문 특징은 높게 쳐서(IDF) 최근 본 공고들과의 코사인 유사도로 점수를 매긴다.

/** 추천에 분석하는 최근 본 공모전 수(중복 제외). */
export const RECENT_VIEW_ANALYSIS_LIMIT = 10;

// 한 단계 전에 본 공고일수록 영향이 줄어든다. 10번째 공고는 가장 최근 공고의 약 1/4.
const RECENCY_DECAY = 0.85;
// 서비스 내 신청서로 모집하는 공고 우대. 유사도에 곱하므로 관련 없는 공고가 우대만으로 올라오지 않는다.
const SEMO_FORM_MULTIPLIER = 1.2;

const FEATURE_WEIGHT = { category: 3, theme: 2, tag: 2, word: 1, target: 0.5 } as const;

export interface RecommendableChallenge {
  id: string;
  title: string;
  category: string | null;
  topics: string[] | null;
  hashtags: string[] | null;
  targets: string[] | null;
}

export interface RecommendationCandidate extends RecommendableChallenge {
  recruitMethod: string;
  viewCount: number;
  createdAt: Date;
}

type FeatureVector = Map<string, number>;

// 예전 분야 값 → 새 분야(예: 'IT/SW' → 'IT/과학'). 저장 시기가 달라도 같은 분야로 비교한다.
const CANONICAL_CATEGORIES = new Map<string, string[]>();
for (const [category, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) {
    CANONICAL_CATEGORIES.set(alias, [...(CANONICAL_CATEGORIES.get(alias) ?? []), category]);
  }
}

// 'AI'·'SW' 같은 영문 키워드는 'email'처럼 다른 단어 안에서 걸리지 않게 영문 경계를 확인한다.
const keywordPattern = (keyword: string): RegExp => {
  const escaped = keyword.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return /^[a-z]+$/i.test(keyword)
    ? new RegExp(`(?<![a-z])${escaped}(?![a-z])`)
    : new RegExp(escaped);
};

// 제목으로 알아내는 주제. 분야가 '대외활동'뿐인 공고도 제목으로 성격을 구분한다.
const TITLE_TOPICS = Object.entries(CHALLENGE_THEMES).flatMap(([theme, { topics }]) =>
  Object.entries(topics ?? {}).map(([topic, { titleKeywords }]) => ({
    key: `theme:${theme}/${topic}`,
    patterns: titleKeywords.map(keywordPattern),
  })),
);

const words = (value: string): string[] =>
  (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    // 한 글자와 '2026년'·'1기'·'제12회' 같은 회차·연도는 공고의 성격을 말해 주지 않는다.
    (word) => word.length > 1 && !/^제?\d+[\p{L}]?$/u.test(word),
  );

function extractFeatures(challenge: RecommendableChallenge): FeatureVector {
  const features: FeatureVector = new Map();
  for (const value of (challenge.category ?? '').split(',')) {
    const category = value.trim();
    if (!category) continue;
    for (const canonical of CANONICAL_CATEGORIES.get(category) ?? [category]) {
      features.set(`category:${canonical}`, FEATURE_WEIGHT.category);
    }
  }
  const title = challenge.title.toLowerCase();
  for (const { key, patterns } of TITLE_TOPICS) {
    if (patterns.some((pattern) => pattern.test(title))) features.set(key, FEATURE_WEIGHT.theme);
  }
  for (const word of words(title)) features.set(`word:${word}`, FEATURE_WEIGHT.word);
  for (const tag of [...(challenge.topics ?? []), ...(challenge.hashtags ?? [])].flatMap(words)) {
    features.set(`tag:${tag}`, FEATURE_WEIGHT.tag);
  }
  for (const target of challenge.targets ?? []) {
    if (target !== '제한없음') features.set(`target:${target}`, FEATURE_WEIGHT.target);
  }
  return features;
}

/** 특징별 IDF를 곱하고 길이 1로 정규화한다. 제목이 길거나 태그가 많다고 유리해지지 않는다. */
function toUnitVector(features: FeatureVector, idf: (feature: string) => number): FeatureVector {
  const weighted = [...features].map(([key, weight]) => [key, weight * idf(key)] as const);
  const norm = Math.hypot(...weighted.map(([, weight]) => weight));
  return new Map(norm === 0 ? [] : weighted.map(([key, weight]) => [key, weight / norm]));
}

function dot(left: FeatureVector, right: FeatureVector): number {
  let sum = 0;
  for (const [key, weight] of left) sum += weight * (right.get(key) ?? 0);
  return sum;
}

/**
 * 최근 본 공모전(최신순)과 비슷한 순서로 후보 id를 최대 limit개 고른다.
 * 하나를 고를 때마다 그 공고와 닮은 '최근 본 공고'의 영향력을 줄여, 여러 분야를 봤다면 추천도 고르게 섞인다.
 * 방금 본 공고는 뒤로 미뤄 새 공고가 모자랄 때만 채우고, 점수가 같으면 조회수 → 최신순이다.
 */
export function recommendFromRecentViews(
  recentViews: readonly RecommendableChallenge[],
  candidates: readonly RecommendationCandidate[],
  limit: number,
): string[] {
  const analyzed = recentViews.slice(0, RECENT_VIEW_ANALYSIS_LIMIT);
  const viewedIds = new Set(analyzed.map((challenge) => challenge.id));
  const candidateFeatures = candidates.map(extractFeatures);

  const documentFrequency = new Map<string, number>();
  for (const features of candidateFeatures) {
    for (const key of features.keys()) {
      documentFrequency.set(key, (documentFrequency.get(key) ?? 0) + 1);
    }
  }
  const idf = (key: string) =>
    Math.log(1 + candidates.length / Math.max(1, documentFrequency.get(key) ?? 0));

  const views = analyzed.map((challenge, index) => ({
    vector: toUnitVector(extractFeatures(challenge), idf),
    influence: RECENCY_DECAY ** index,
  }));
  const byPopularity = candidates
    .map((challenge, index) => {
      const vector = toUnitVector(candidateFeatures[index]!, idf);
      return {
        challenge,
        boost: challenge.recruitMethod === 'seMOchall' ? SEMO_FORM_MULTIPLIER : 1,
        similarities: views.map((view) => dot(vector, view.vector)),
      };
    })
    .sort(
      (left, right) =>
        right.challenge.viewCount - left.challenge.viewCount ||
        right.challenge.createdAt.getTime() - left.challenge.createdAt.getTime() ||
        left.challenge.id.localeCompare(right.challenge.id),
    );

  const picked: string[] = [];
  const pickFrom = (pool: typeof byPopularity) => {
    while (picked.length < limit && pool.length > 0) {
      let bestIndex = 0;
      let bestScore = -1;
      for (const [index, { similarities, boost }] of pool.entries()) {
        const score =
          boost *
          similarities.reduce((sum, value, view) => sum + value * views[view]!.influence, 0);
        // 더 높을 때만 바꾸므로 동점이면 앞선(인기·최신) 공고가 남는다.
        if (score > bestScore) {
          bestIndex = index;
          bestScore = score;
        }
      }
      const best = pool.splice(bestIndex, 1)[0]!;
      picked.push(best.challenge.id);
      best.similarities.forEach((value, view) => {
        views[view]!.influence *= Math.max(0, 1 - value);
      });
    }
  };
  pickFrom(byPopularity.filter(({ challenge }) => !viewedIds.has(challenge.id)));
  pickFrom(byPopularity.filter(({ challenge }) => viewedIds.has(challenge.id)));
  return picked;
}
