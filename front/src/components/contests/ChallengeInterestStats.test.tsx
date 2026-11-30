import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { useAuth } from '@/features/auth/AuthProvider';
import { ChallengeInterestStats } from './ChallengeInterestStats';

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('@semochal/api-client', () => ({
  generated: { useGetChallengeBookmarkStats: vi.fn() },
}));

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: vi.fn() }));

vi.mock('@/components/common/Primitives', () => ({
  Button: ({ children }: { children?: ReactNode }) => <button>{children}</button>,
  Muted: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  SectionHeader: ({ title, action }: { title: string; action?: ReactNode }) => (
    <div>
      <h2>{title}</h2>
      {action}
    </div>
  ),
}));

const CHALLENGE_ID = '346b34db-ab07-4ab0-9242-6ed941420506';

function setAuth(status: 'authenticated' | 'unauthenticated' | 'loading' | 'error') {
  vi.mocked(useAuth).mockReturnValue({ status } as never);
}

function setStats(response: unknown, isPending = false) {
  vi.mocked(generated.useGetChallengeBookmarkStats).mockReturnValue({
    data: response,
    isPending,
  } as never);
}

const overlayTitle = () => screen.queryByText('이 공고를 스크랩한 사용자들이 궁금하다면?');
const emptyNotice = () => screen.queryByText('아직 통계를 보여주기엔 스크랩이 적어요.');

describe('ChallengeInterestStats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => cleanup());

  it('비로그인 사용자에게는 로그인 CTA를 보여주고 통계 API를 호출하지 않는다', () => {
    setAuth('unauthenticated');
    setStats(undefined);
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(overlayTitle()).not.toBeNull();
    const cta = screen.getByRole('link', { name: '로그인하고 통계 보기' });
    expect(cta.getAttribute('href')).toBe(
      `/login?next=${encodeURIComponent(`/contests/${CHALLENGE_ID}`)}`,
    );
    expect(vi.mocked(generated.useGetChallengeBookmarkStats)).toHaveBeenCalledWith(
      CHALLENGE_ID,
      expect.objectContaining({ query: expect.objectContaining({ enabled: false }) }),
    );
  });

  it('관심분야 미설정 사용자에게는 정보 입력 CTA와 스크랩 기준 인원을 보여준다', () => {
    setAuth('authenticated');
    setStats({ status: 200, data: { total: 12, unlocked: false, stats: null } });
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(overlayTitle()).not.toBeNull();
    const cta = screen.getByRole('link', { name: '정보 입력하고 통계 보기' });
    expect(cta.getAttribute('href')).toBe('/my/interests');
    expect(screen.getByText('스크랩한 12명 기준')).not.toBeNull();
  });

  it('unlocked 상태면 그룹별 분포와 인원수를 보여주고 빈 그룹은 숨긴다', () => {
    setAuth('authenticated');
    setStats({
      status: 200,
      data: {
        total: 8,
        unlocked: true,
        stats: {
          interests: [
            { label: '개발', count: 5 },
            { label: '디자인', count: 2 },
          ],
          stacks: [{ label: 'React', count: 4 }],
          positions: [],
          regions: [{ label: '서울', count: 3 }],
        },
      },
    });
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(screen.getByText('실시간 관심 현황')).not.toBeNull();
    expect(screen.getByText('관심분야')).not.toBeNull();
    expect(screen.getByText('개발')).not.toBeNull();
    expect(screen.getByText('5명')).not.toBeNull();
    expect(screen.getByText('기술 스택')).not.toBeNull();
    expect(screen.getByText('React')).not.toBeNull();
    expect(screen.getByText('지역')).not.toBeNull();
    // 값이 없는 그룹(직무)은 제목도 렌더하지 않는다.
    expect(screen.queryByText('직무')).toBeNull();
    expect(overlayTitle()).toBeNull();
  });

  it('unlocked여도 통계가 null이면 스크랩 부족 안내를 보여준다', () => {
    setAuth('authenticated');
    setStats({ status: 200, data: { total: 3, unlocked: true, stats: null } });
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(emptyNotice()).not.toBeNull();
    expect(overlayTitle()).toBeNull();
  });

  it('모든 그룹이 비어 있으면 스크랩 부족 안내를 보여준다', () => {
    setAuth('authenticated');
    setStats({
      status: 200,
      data: {
        total: 6,
        unlocked: true,
        stats: { interests: [], stacks: [], positions: [], regions: [] },
      },
    });
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(emptyNotice()).not.toBeNull();
  });

  it('통계 조회가 실패(비-200)하면 오류 안내를 보여준다', () => {
    setAuth('authenticated');
    setStats({ status: 404, data: undefined });
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(screen.getByText('관심 현황을 불러오지 못했어요.')).not.toBeNull();
    expect(overlayTitle()).toBeNull();
    expect(emptyNotice()).toBeNull();
  });

  it('로딩 중에는 잠금·통계·안내 UI를 보여주지 않는다', () => {
    setAuth('authenticated');
    setStats(undefined, true);
    render(<ChallengeInterestStats challengeId={CHALLENGE_ID} />);

    expect(overlayTitle()).toBeNull();
    expect(emptyNotice()).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
