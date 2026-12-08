import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PeopleRecommendPage } from './PeopleRecommendPage';

const mocks = vi.hoisted(() => ({ params: [] as Record<string, unknown>[] }));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListRecommendedPeople: (params: Record<string, unknown>) => {
      mocks.params.push(params);
      return { data: { status: 200, data: [] }, isPending: false, isError: false, isSuccess: true };
    },
  },
}));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Content: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('./ScoutModal', () => ({ ScoutModal: () => null }));

describe('PeopleRecommendPage', () => {
  afterEach(() => {
    cleanup();
    mocks.params = [];
  });

  it('조건이 없으면 내 프로필 기준 추천을 조회한다', () => {
    render(<PeopleRecommendPage />);
    expect(mocks.params.at(-1)).toEqual({ limit: 20 });
    expect(screen.getByText(/내 프로필 기준 추천 팀원/)).toBeTruthy();
  });

  it('선택한 포지션·기술스택·지역 묶음을 콤마 목록으로 보낸다', async () => {
    const user = userEvent.setup();
    render(<PeopleRecommendPage />);
    await user.click(screen.getByRole('button', { name: '디자이너' }));
    await user.click(screen.getByRole('button', { name: 'Figma' }));
    await user.click(screen.getByRole('button', { name: 'React' }));
    await user.click(screen.getByRole('button', { name: '경기/인천' }));

    expect(mocks.params.at(-1)).toEqual({
      limit: 20,
      position: '디자이너',
      stack: 'Figma,React',
      region: '경기,인천',
    });
    expect(
      screen.getByText('선택한 조건과 맞는 분이 없어요. 조건을 바꾸거나 더 넓혀보세요.'),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '선택 초기화' }));
    expect(mocks.params.at(-1)).toEqual({ limit: 20 });
  });

  it('직업은 콤마 목록, 수상·인증은 badge 키로 보낸다', async () => {
    const user = userEvent.setup();
    render(<PeopleRecommendPage />);
    await user.click(screen.getByRole('button', { name: '대학생' }));
    await user.click(screen.getByRole('button', { name: '고등학생' }));
    await user.click(screen.getByRole('button', { name: '수상 실적' }));
    await user.click(screen.getByRole('button', { name: '포트폴리오 인증' }));

    expect(mocks.params.at(-1)).toEqual({
      limit: 20,
      occupation: '대학생,고등학생',
      badge: 'awards,portfolio',
    });
  });
});
