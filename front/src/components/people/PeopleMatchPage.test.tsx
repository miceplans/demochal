import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_RADAR_MS, PeopleMatchPage } from './PeopleMatchPage';

const mocks = vi.hoisted(() => ({
  params: [] as Record<string, unknown>[],
  result: {} as Record<string, unknown>,
}));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useListRecommendedPeople: (params: Record<string, unknown>) => {
      mocks.params.push(params);
      return mocks.result;
    },
  },
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Content: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('./ScoutModal', () => ({ ScoutModal: () => null }));
vi.mock('./PersonCard', () => ({
  PersonCard: ({ person }: { person: { name: string } }) => <div>{person.name}</div>,
}));

const success = (data: unknown[]) => ({
  data: { status: 200, data },
  isPending: false,
  isError: false,
  isSuccess: true,
});

describe('PeopleMatchPage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    mocks.params = [];
  });

  it('응답이 와도 최소 시간 동안 레이더 로딩을 보여준 뒤 목록을 보여준다', () => {
    mocks.result = success([{ id: 'u1', name: '맞는사람' }]);
    render(<PeopleMatchPage />);
    expect(mocks.params.at(-1)).toEqual({ limit: 20 });
    expect(screen.getByRole('status').textContent).toContain('나와 맞는 사람을 찾는 중이에요');
    expect(screen.queryByText('맞는사람')).toBeNull();

    act(() => vi.advanceTimersByTime(MIN_RADAR_MS));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('맞는사람')).toBeTruthy();
  });

  it('조회 중이면 최소 시간이 지나도 레이더를 유지한다', () => {
    mocks.result = { data: undefined, isPending: true, isError: false, isSuccess: false };
    render(<PeopleMatchPage />);
    act(() => vi.advanceTimersByTime(MIN_RADAR_MS));
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('추천이 없으면 빈 상태를 보여준다', () => {
    mocks.result = success([]);
    render(<PeopleMatchPage />);
    act(() => vi.advanceTimersByTime(MIN_RADAR_MS));
    expect(screen.getByText('나와 맞는 분을 찾지 못했어요')).toBeTruthy();
  });
});
