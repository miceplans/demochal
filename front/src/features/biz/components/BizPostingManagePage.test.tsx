import { ThemeProvider } from '@emotion/react';
import { cleanup, fireEvent, render as renderRaw, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BizPostingManagePage } from './BizPostingManagePage';

const mocks = vi.hoisted(() => ({
  stats: vi.fn(),
  challenge: {} as Record<string, unknown>,
}));

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'ch-1' }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('./ApplicationTable', () => ({ ApplicationTable: () => <div>지원자 표</div> }));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetMyChallenge: () => ({ data: { status: 200, data: mocks.challenge } }),
    useGetMyChallengeStats: (id: string) => mocks.stats(id) ?? { isPending: true },
    useListManagedApplications: () => ({ data: { status: 200, data: [] } }),
    useUpdateApplication: () => ({ mutateAsync: vi.fn() }),
  },
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BizLink: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={`/biz${href}`}>{children}</a>
  ),
}));

const full = {
  id: 'ch-1',
  publicNo: 7,
  title: '해커톤',
  startDate: '2025-01-01',
  endDate: '2025-02-01',
  thumbnailUrl: '/thumb.jpg',
  posterUrl: '/poster.jpg',
  host: '주최사',
  prizeAmount: 500,
  price: 0,
  homepageUrl: 'https://example.com/',
  recruitUrl: 'javascript:void(0)',
};
const renderPage = (challenge: Record<string, unknown> = full) => {
  mocks.challenge = challenge;
  return renderRaw(<BizPostingManagePage />, {
    wrapper: ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>,
  });
};

describe('BizPostingManagePage 공고 상세', () => {
  afterEach(() => {
    cleanup();
    mocks.stats.mockReset();
  });

  it('원본 포스터, 주최, 등록 정보와 안전한 링크만 표시한다', () => {
    renderPage();
    const header = screen.getByRole('region', { name: '공고 정보' });
    const info = within(header);
    expect(header.querySelector('img')?.getAttribute('src')).toBe('/poster.jpg');
    expect(info.getByText('주최사')).toBeTruthy();
    expect(info.getByText('500만원')).toBeTruthy();
    expect(info.getByText('무료')).toBeTruthy();
    expect(info.getByRole('link', { name: 'https://example.com/' })).toBeTruthy();
    expect(info.getByText('javascript:void(0)').closest('a')).toBeNull();
  });

  it('포스터와 상금이 없으면 제목 첫 글자를 보여주고 상금을 생략한다', () => {
    renderPage({ id: 'ch-1', title: '디자인', startDate: '2025-01-01', endDate: '2025-02-01' });
    expect(screen.getByText('디')).toBeTruthy();
    expect(screen.queryByText('총 상금')).toBeNull();
  });

  it('편집·신청폼·공개 상세 링크와 지원자 표를 보여준다', () => {
    renderPage();
    const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(hrefOf('챌린지 편집하기')).toBe('/biz/postings/ch-1/edit');
    expect(hrefOf('신청폼 만들기')).toBe('/biz/postings/ch-1/form');
    expect(hrefOf('자세히 보기')).toContain('/contests/7');
    expect(screen.getByText('지원자 표')).toBeTruthy();
  });

  it('기간에 맞춰 월별 수치를 바꾸고 지원자 비율을 보여준다', () => {
    mocks.stats.mockReturnValue({
      data: {
        status: 200,
        data: {
          exposure: { value: 1234 },
          bookmarks: { value: 3 },
          monthlyExposure: [1, 2, 3, 4, 5, 6].map((n) => ({ label: n + '월', value: n })),
          applicantDistribution: [55, 45].map((value) => ({ label: '그룹' + value, value })),
        },
      },
    });
    renderPage();
    expect(mocks.stats).toHaveBeenCalledWith('ch-1');
    expect(screen.getByText('1,234회')).toBeTruthy();
    expect(screen.getByText('3개')).toBeTruthy();
    expect(screen.getByText('55%')).toBeTruthy();
    fireEvent.click(screen.getByText('3개월'));
    expect(screen.queryByText('1월')).toBeNull();
    expect(screen.getByText('6월')).toBeTruthy();
  });

  it('누락된 집계와 중복 월 라벨, 빈 지원자 분포를 표시한다', () => {
    mocks.stats.mockReturnValue({
      data: {
        status: 200,
        data: {
          monthlyExposure: [
            { label: '1월', value: 3 },
            { label: '1월', value: 5 },
          ],
        },
      },
    });
    renderPage();
    expect(
      within(screen.getByRole('region', { name: '조회 및 북마크' })).getAllByText('—'),
    ).toHaveLength(2);
    expect(screen.getAllByText('1월')).toHaveLength(2);
    expect(screen.getByText('아직 지원자가 없습니다.')).toBeTruthy();
  });

  it('통계만 실패하면 공고 정보는 유지하고 통계만 재시도한다', () => {
    const refetch = vi.fn();
    mocks.stats.mockReturnValue({ isError: true, refetch });
    renderPage();
    expect(screen.getByRole('region', { name: '공고 정보' })).toBeTruthy();
    fireEvent.click(screen.getByText('다시 시도'));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
