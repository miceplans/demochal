import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BizDashboardPage } from './BizDashboardPage';

const mocks = vi.hoisted(() => ({
  dashboard: {} as Record<string, unknown>,
  cards: [] as { id: string; cardName?: string; maskedNumber: string }[],
}));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetBizDashboard: () => ({ data: { data: mocks.dashboard }, isError: false }),
    useListPaymentCards: () => ({ data: { data: mocks.cards } }),
  },
}));
vi.mock('@/components/biz/BizShell', () => ({
  BizContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BizLink: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  PageTitle: ({ children }: { children: React.ReactNode }) => <h1>{children}</h1>,
  PrimaryButton: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />,
}));
vi.mock('@/components/biz/BizChart', () => ({
  BizChart: ({ ariaLabel, labels }: { ariaLabel: string; labels: string[] }) => (
    <div data-testid="chart" aria-label={ariaLabel}>
      {labels.join(',')}
    </div>
  ),
}));
vi.mock('../useRegisterBillingCard', () => ({
  useRegisterBillingCard: () => ({ register: vi.fn(), registering: false }),
}));

const baseDashboard = {
  paymentTotal: 0,
  payments: [],
  activeAds: [],
  adExposure: { value: 118, deltaPercent: null },
  adDaily: [],
  kpis: {
    activePostings: 42,
    newApplications: { value: 5, deltaPercent: 0 },
    pendingReview: 5,
    weeklyViews: { value: 37, deltaPercent: -12.5 },
  },
  trend: {
    daily: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      views: i,
      applications: 0,
    })),
    monthly: [
      { month: '2026-10', label: '10월', views: 10, applications: 0 },
      { month: '2026-11', label: '11월', views: 0, applications: 0 },
      { month: '2026-12', label: '12월', views: 5, applications: 1 },
    ],
  },
  funnel: { views: 100, bookmarks: 10, applications: 5, accepted: 1 },
  topPostings: [
    {
      id: 'p1',
      title: '조회 많은 공고',
      endDate: '2026-12-31T00:00:00Z',
      views: 100,
      applications: 5,
      bookmarks: 10,
    },
  ],
  deadlines: [],
};

describe('BizDashboardPage', () => {
  afterEach(() => {
    cleanup();
    mocks.cards = [];
  });

  it('핵심 숫자 4개와 증감(0%는 회색, 비교값 없으면 신규)을 보여준다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    const kpis = within(screen.getByLabelText('핵심 지표'));
    expect(kpis.getByText('42개')).toBeTruthy();
    expect(kpis.getByText('37회')).toBeTruthy();
    expect(kpis.getByText('-12.5% 전주 대비').dataset.tone).toBe('down');
    expect(kpis.getByText('0% 전주 대비').dataset.tone).toBe('flat');
    // 광고 노출수는 광고 집계(118)이고, 비교 기준이 없으면 '신규'로 표기한다.
    expect(screen.getByText('118회')).toBeTruthy();
    expect(screen.getByText('신규').dataset.tone).toBe('flat');
  });

  it('추이 그래프는 기본 30일 일별 데이터를 쓴다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    const chart = screen.getByLabelText('30일 조회수·신청수 추이');
    expect(chart.textContent?.split(',')).toHaveLength(30);
  });

  it('결제수단이 없으면 대시보드에서 바로 등록할 수 있다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    expect(screen.getByRole('button', { name: '결제수단 등록' })).toBeTruthy();
  });

  it('공고 성과 TOP 5와 빈 상태를 보여준다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    expect(screen.getByText('조회 많은 공고')).toBeTruthy();
    expect(screen.getByText('7일 안에 마감되는 공고가 없어요.')).toBeTruthy();
    expect(screen.getByText('진행중인 광고가 없어요.')).toBeTruthy();
  });
});
