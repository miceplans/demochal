import { describe, expect, it } from 'vitest';
import {
  recommendFromRecentViews,
  type RecommendationCandidate,
} from './recent-view-recommendation.js';

function challenge(
  id: string,
  title: string,
  category: string | null,
  overrides: Partial<RecommendationCandidate> = {},
): RecommendationCandidate {
  return {
    id,
    title,
    category,
    topics: [],
    hashtags: [],
    targets: null,
    recruitMethod: 'external',
    viewCount: 0,
    createdAt: new Date('2026-12-01'),
    ...overrides,
  };
}

describe('recommendFromRecentViews', () => {
  it('최근 본 공모전과 비슷한 공모전을 인기 공모전보다 먼저 추천한다', () => {
    const result = recommendFromRecentViews(
      [challenge('v', '브랜드 디자인 공모전', '디자인')],
      [
        challenge('popular', '전국 백일장', '문학', { viewCount: 9999 }),
        challenge('similar', '패키지 디자인 공모전', '디자인'),
      ],
      2,
    );
    expect(result).toEqual(['similar', 'popular']);
  });

  it('11번째로 본 공모전은 분석하지 않는다', () => {
    const recent = Array.from({ length: 10 }, (_, i) => challenge(`v${i}`, '전국 백일장', '문학'));
    const candidates = [
      challenge('design', '패키지 디자인', '디자인'),
      challenge('popular', '마라톤', '스포츠/e-스포츠', { viewCount: 10 }),
    ];
    const eleventh = challenge('v10', '패키지 디자인', '디자인');

    expect(recommendFromRecentViews([...recent, eleventh], candidates, 1)).toEqual(['popular']);
    expect(recommendFromRecentViews([...recent.slice(1), eleventh], candidates, 1)).toEqual([
      'design',
    ]);
  });

  it('대부분의 공고에 붙은 분야보다 드문 공통점을 높게 친다', () => {
    const common = Array.from({ length: 20 }, (_, i) =>
      challenge(`common${i}`, `동아리 모집 ${i}`, '대외활동', { viewCount: 100 }),
    );
    const result = recommendFromRecentViews(
      [challenge('v', '캐나다 해외봉사', '대외활동,해외')],
      [...common, challenge('abroad', '호주 인턴', '해외')],
      1,
    );
    expect(result).toEqual(['abroad']);
  });

  it('예전 분야 값과 새 분야 값을 같은 분야로 본다', () => {
    const result = recommendFromRecentViews(
      [challenge('v', '가나다', 'IT/SW')],
      [
        challenge('other', '라마바', '문학', { viewCount: 10 }),
        challenge('it', '사아자', 'IT/과학'),
      ],
      1,
    );
    expect(result).toEqual(['it']);
  });

  it('여러 분야를 봤으면 추천도 섞는다', () => {
    const recent = [
      ...['v1', 'v2', 'v3'].map((id) => challenge(id, '영상 공모전', '영상/UCC')),
      challenge('v4', '창업 경진대회', '창업/취업'),
    ];
    const candidates = [
      ...['a', 'b', 'c', 'd'].map((id) => challenge(id, '영상 공모전', '영상/UCC')),
      challenge('startup', '창업 경진대회', '창업/취업'),
    ];
    expect(recommendFromRecentViews(recent, candidates, 2)).toContain('startup');
  });

  it('방금 본 공모전은 새 공모전이 모자랄 때만 채운다', () => {
    const viewed = challenge('v', '브랜드 디자인', '디자인');
    const candidates = [viewed, challenge('new', '백일장', '문학')];
    expect(recommendFromRecentViews([viewed], candidates, 1)).toEqual(['new']);
    expect(recommendFromRecentViews([viewed], candidates, 5)).toEqual(['new', 'v']);
  });

  it('서비스 신청서 공고는 비슷할 때만 우대한다', () => {
    const result = recommendFromRecentViews(
      [challenge('v', '디자인 공모전', '디자인')],
      [
        challenge('external', '디자인 공모전', '디자인', { viewCount: 10 }),
        challenge('semo-unrelated', '백일장', '문학', { recruitMethod: 'seMOchall' }),
        challenge('semo', '디자인 공모전', '디자인', { recruitMethod: 'seMOchall' }),
      ],
      3,
    );
    expect(result).toEqual(['semo', 'external', 'semo-unrelated']);
  });

  it('비교할 특징이 없어도 인기순으로 채운다', () => {
    const result = recommendFromRecentViews(
      [challenge('v', '', null)],
      [challenge('low', '', null), challenge('high', '', null, { viewCount: 5 })],
      2,
    );
    expect(result).toEqual(['high', 'low']);
  });
});
