import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Team } from '@/data/user-design';
import { TeamCard } from './TeamCard';

afterEach(cleanup);

const team = {
  id: 't1',
  name: '세모팀',
  challenge: '창업 공모전',
  poster: 'https://cdn.example.com/poster.webp',
  joined: 1,
  capacity: 4,
  recruitingRoles: [],
  filledRoles: [],
} as unknown as Team;

describe('TeamCard 포스터 alt', () => {
  it.each(['default', 'thumbnail'] as const)('%s 카드는 공모전 제목을 alt로 쓴다', (variant) => {
    render(<TeamCard team={team} variant={variant} />);
    expect(screen.getByAltText('창업 공모전')).toBeTruthy();
  });

  it('공모전 제목이 없으면 팀 이름을 alt로 쓴다', () => {
    render(<TeamCard team={{ ...team, challenge: '' }} />);
    expect(screen.getByAltText('세모팀')).toBeTruthy();
  });
});
