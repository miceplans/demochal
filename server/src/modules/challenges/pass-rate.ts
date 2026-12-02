import { interestsMatch } from './interest-matching.js';

// '합격확률순'(sort=passRate) 점수. 실제 합격률 데이터(시상 인원 대비 지원자 수)가 없어
// 관심사 일치 + 경쟁률(접수된 신청 + 북마크 수)이 낮을수록 높은 점수로 근사한다.
// 관심사 하나 일치(100)는 경쟁이 전혀 없는 공고(100)와 같은 무게라, 관심사가 맞으면서
// 경쟁이 덜한 공고가 가장 위에 온다.
// TODO: 공고에 시상 인원을 받게 되면 (시상 인원 ÷ 지원자 수)로 바꾼다.
const INTEREST_MATCH_SCORE = 100;
const MAX_LOW_COMPETITION_SCORE = 100;
// 경쟁 지표가 이만큼 쌓이면 경쟁률 점수가 절반이 된다.
const COMPETITION_HALF_POINT = 5;

export interface PassRateCandidate {
  id: string;
  category: string | null;
  createdAt: Date;
}

export interface CompetitionCounts {
  applications: number;
  bookmarks: number;
}

export function passRateScore(
  candidate: PassRateCandidate,
  interests: readonly string[],
  competition: CompetitionCounts,
): number {
  const interestScore =
    interests.filter((interest) => interestsMatch(interest, candidate.category)).length *
    INTEREST_MATCH_SCORE;
  const contenders = competition.applications + competition.bookmarks;
  const lowCompetitionScore = MAX_LOW_COMPETITION_SCORE / (1 + contenders / COMPETITION_HALF_POINT);
  return interestScore + lowCompetitionScore;
}

/** 점수 내림차순, 동점이면 최신 등록순 → id 순으로 결정적으로 정렬한다. */
export function rankByPassRate<T extends PassRateCandidate>(
  candidates: readonly T[],
  interests: readonly string[],
  competition: ReadonlyMap<string, CompetitionCounts>,
): T[] {
  return candidates
    .map((candidate) => ({
      candidate,
      score: passRateScore(
        candidate,
        interests,
        competition.get(candidate.id) ?? { applications: 0, bookmarks: 0 },
      ),
    }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.candidate.createdAt.getTime() - left.candidate.createdAt.getTime() ||
        left.candidate.id.localeCompare(right.candidate.id),
    )
    .map(({ candidate }) => candidate);
}
