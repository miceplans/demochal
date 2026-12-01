import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { ChallengeAwardsSection } from './ChallengeAwardsSection';

const mocks = vi.hoisted(() => ({ awards: [] as Array<Record<string, unknown>> }));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListChallengeAwards: () => ({ data: { status: 200, data: mocks.awards } }),
  },
}));

describe('ChallengeAwardsSection', () => {
  afterEach(() => {
    cleanup();
    mocks.awards = [];
  });

  const renderSection = () =>
    render(
      <ThemeProvider theme={theme}>
        <ChallengeAwardsSection challengeId="c1" />
      </ThemeProvider>,
    );

  it('수상작이 없으면 섹션을 그리지 않는다', () => {
    renderSection();
    expect(screen.queryByRole('region', { name: '수상작' })).toBeNull();
  });

  it('등록된 수상작을 시상명과 함께 보여준다', () => {
    mocks.awards = [
      { id: 'a1', rank: '대상', winnerName: '팀 세모' },
      { id: 'a2', rank: '우수상', winnerName: '팀 네모' },
    ];
    renderSection();
    expect(screen.getByRole('region', { name: '수상작' })).toBeTruthy();
    expect(screen.getByText('대상')).toBeTruthy();
    expect(screen.getByText(/팀 세모/)).toBeTruthy();
    expect(screen.getByText(/팀 네모/)).toBeTruthy();
  });
});
