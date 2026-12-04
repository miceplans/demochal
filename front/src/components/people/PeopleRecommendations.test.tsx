import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecommendedPeople } from './PeopleRecommendations';

const mocks = vi.hoisted(() => ({ people: [] as unknown[] }));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListRecommendedPeople: () => ({
      data: { status: 200, data: mocks.people },
    }),
  },
}));

describe('RecommendedPeople', () => {
  afterEach(() => {
    cleanup();
    mocks.people = [];
  });

  it('저장된 뱃지를 보여주고 기존 깃허브 뱃지와 중복하지 않는다', () => {
    mocks.people = [
      {
        id: 'u1',
        name: '지원한사람',
        profileImageUrl: null,
        stacks: [],
        badges: ['자격증', '깃허브 인증'],
        hasGithub: true,
        hasPortfolio: false,
      },
    ];

    render(<RecommendedPeople onSelect={vi.fn()} />);

    expect(screen.getByText('자격증')).toBeTruthy();
    expect(screen.getAllByText('깃허브 인증')).toHaveLength(1);
  });
});
