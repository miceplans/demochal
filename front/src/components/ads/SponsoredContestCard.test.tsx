import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contest } from '@/data/user-design';
import { SponsoredContestCard } from './SponsoredContestCard';

const mocks = vi.hoisted(() => ({ impression: vi.fn(), click: vi.fn() }));
vi.mock('@semochal/api-client', () => ({
  generated: { recordAdImpression: mocks.impression, recordAdClick: mocks.click },
}));
vi.mock('@/components/contests/ResponsiveContestCard', () => ({
  ResponsiveContestCard: ({ contest }: { contest: { title: string } }) => (
    <div>
      <a href="#detail">{contest.title}</a>
      <button type="button">북마크</button>
    </div>
  ),
}));

const contest = { id: 'c1', title: '공공데이터 공모전', category: '기획', days: 3 } as Contest;

describe('SponsoredContestCard', () => {
  let notify: (isIntersecting: boolean) => void;

  beforeEach(() => {
    mocks.impression.mockReset().mockResolvedValue({});
    mocks.click.mockReset().mockResolvedValue({});
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          notify = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe() {}
        disconnect() {
          notify = () => {};
        }
      },
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('광고 표시를 달고 화면에 보일 때 노출을 한 번만 기록한다', () => {
    render(<SponsoredContestCard adId="ad-1" contest={contest} />);
    expect(screen.getByText('광고')).toBeTruthy();

    act(() => notify(false));
    expect(mocks.impression).not.toHaveBeenCalled();
    act(() => notify(true));
    act(() => notify(true));
    expect(mocks.impression).toHaveBeenCalledTimes(1);
    expect(mocks.impression).toHaveBeenCalledWith('ad-1', { eventId: expect.any(String) });
  });

  it('상세 링크를 누를 때만 클릭을 기록하고 북마크는 세지 않는다', () => {
    render(<SponsoredContestCard adId="ad-1" contest={contest} />);

    fireEvent.click(screen.getByRole('button', { name: '북마크' }));
    expect(mocks.click).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link'));
    expect(mocks.click).toHaveBeenCalledTimes(1);
  });
});
