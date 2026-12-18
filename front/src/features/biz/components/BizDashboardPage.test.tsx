import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BizDashboardPage } from './BizDashboardPage';

const mocks = vi.hoisted(() => ({
  dashboard: {} as Record<string, unknown>,
  cards: [] as { id: string; cardName?: string; maskedNumber: string }[],
  params: [] as unknown[],
}));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetBizDashboard: (params: unknown) => {
      mocks.params.push(params);
      return { data: { data: mocks.dashboard }, isError: false };
    },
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
    from: '2026-11-01',
    to: '2026-11-30',
    daily: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      views: i,
      applications: 0,
      bookmarks: 0,
    })),
    monthly: [
      { month: '2026-10', label: '10월', views: 10, applications: 0 },
      { month: '2026-11', label: '11월', views: 0, applications: 0 },
      { month: '2026-12', label: '12월', views: 5, applications: 1 },
    ],
  },
  postingTrend: [
    {
      id: 'p1',
      title: '아주 긴 제목의 조회 많은 공고입니다',
      views: Array.from({ length: 30 }, () => 1),
    },
  ],
  breakdown: {
    weekday: [1, 2, 3, 4, 5, 6, 7],
    hour: Array.from({ length: 24 }, (_, h) => h),
    applicationStatus: { pending: 5, reviewing: 0, accepted: 1, rejected: 2 },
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

  it('추이는 기본 최근 30일 일별 데이터와 기간 합계를 보여준다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    expect(mocks.params.at(-1)).toMatchObject({ from: expect.any(String), to: expect.any(String) });
    const chart = screen.getByLabelText('2026.11.01 ~ 2026.11.30 조회수·신청수 추이');
    expect(chart.textContent?.split(',')).toHaveLength(30);
    // 0+1+…+29 = 435회, 30일 평균 14.5회
    const summary = within(screen.getByLabelText('기간 합계'));
    expect(summary.getByText('435회')).toBeTruthy();
    expect(summary.getByText('14.5회')).toBeTruthy();
  });

  it('일별 표로 날짜별 조회수를 최신순으로 볼 수 있다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: '일별 표' }));
    const rows = within(
      screen.getByRole('table', { name: '2026.11.01 ~ 2026.11.30 일별 조회수·신청수' }),
    ).getAllByRole('row');
    expect(rows).toHaveLength(31);
    expect(rows[1]?.textContent).toBe('2026.11.302900');
  });

  it('직접 설정한 기간은 올바를 때만 조회에 반영한다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: '직접 설정' }));
    fireEvent.change(screen.getByLabelText('시작일'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('종료일'), { target: { value: '2026-11-01' } });
    expect(screen.getByRole('alert').textContent).toContain('시작일이 종료일보다 늦어요');
    expect(mocks.params.at(-1)).not.toMatchObject({ to: '2026-11-01' });
    fireEvent.change(screen.getByLabelText('시작일'), { target: { value: '2026-10-01' } });
    expect(mocks.params.at(-1)).toEqual({ from: '2026-10-01', to: '2026-11-01' });
  });

  it('전체는 월별 추이를 쓰고 기간 파라미터를 보내지 않는다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: '전체(월별)' }));
    expect(mocks.params.at(-1)).toBeUndefined();
    expect(screen.getByLabelText('첫 활동 달부터 이번 달까지 조회수·신청수 추이').textContent).toBe(
      '10월,11월,12월',
    );
  });

  it('공고별 일별 조회수·요일·시간대·신청 상태 그래프를 보여준다', () => {
    mocks.dashboard = baseDashboard;
    render(<BizDashboardPage />);
    const period = '2026.11.01 ~ 2026.11.30';
    expect(
      screen.getByLabelText(`${period} 공고별 일별 조회수`).textContent?.split(','),
    ).toHaveLength(30);
    expect(screen.getByLabelText(`${period} 요일별 조회수`).textContent).toBe(
      '월,화,수,목,금,토,일',
    );
    expect(screen.getByLabelText(`${period} 시간대별 조회수`).textContent?.split(',')).toHaveLength(
      24,
    );
    expect(screen.getByLabelText('신청 상태별 건수').textContent).toBe(
      '검토 대기,검토 중,선정,미선정',
    );
  });

  it('기간에 조회된 공고가 없으면 공고별 그래프 대신 안내를 보여준다', () => {
    mocks.dashboard = { ...baseDashboard, postingTrend: [] };
    render(<BizDashboardPage />);
    expect(screen.getByText('이 기간에 조회된 공고가 없어요.')).toBeTruthy();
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
