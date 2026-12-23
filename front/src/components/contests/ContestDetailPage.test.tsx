import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { ContestDetailPage } from './ContestDetailPage';
import { toSafeHttpUrl } from './ContestDetailPage.logic';
import { textStyle } from '@/styles/typography';

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('@/components/common/UserShell', () => ({
  UserShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Content: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/common/Primitives', () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Button: ({
      children,
      disabled,
      onClick,
    }: {
      children?: ReactNode;
      disabled?: boolean;
      onClick?: () => void;
    }) => (
      <button disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ),
    DesktopOnly: Passthrough,
    MobileOnly: () => null,
    Row: Passthrough,
    Stack: Passthrough,
    Muted: Passthrough,
    Title: Passthrough,
    Tag: Passthrough,
    // eslint-disable-next-line @next/next/no-img-element -- 테스트용 Icon 목이라 최적화 대상이 아니다(MoreMenu가 사용).
    Icon: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
    IconButton: Passthrough,
    HeartIcon: () => null,
    SectionHeader: ({ title, action }: { title: string; action?: ReactNode }) => (
      <div>
        <h2>{title}</h2>
        {action}
      </div>
    ),
  };
});

vi.mock('@/components/common/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

vi.mock('@/features/bookmarks/useBookmarks', () => ({
  isBookmarkableId: (id?: string) => Boolean(id),
  useBookmarks: () => ({ bookmarks: [], toggleBookmark: vi.fn(), isToggling: false }),
}));

const recordViewMutate = vi.fn();
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ setQueryData: vi.fn() }),
}));

vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetChallenge: vi.fn(),
    useListTeams: vi.fn(),
    useListSimilarChallenges: vi.fn(),
    useRecordChallengeView: () => ({ mutate: recordViewMutate }),
    getGetChallengeQueryKey: (id: string) => [`/challenges/${id}`],
  },
}));

vi.mock('./ChallengeAwardsSection', () => ({
  ChallengeAwardsSection: () => null,
}));

vi.mock('./ChallengeInterestStats', () => ({
  ChallengeInterestStats: ({ challengeId }: { challengeId: string }) => (
    <div data-testid="interest-stats" data-challenge-id={challengeId} />
  ),
}));

// jsdom은 IntersectionObserver를 제공하지 않는다 — 관찰 등록을 기록하고 가시성 변화를 수동으로 트리거한다.
type MockObserver = { trigger: (isIntersecting: boolean) => void };
let observers: MockObserver[];

class MockIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    observers.push({
      trigger: (isIntersecting: boolean) => {
        callback(
          [{ isIntersecting } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      },
    });
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const CHALLENGE = {
  id: '346b34db-ab07-4ab0-9242-6ed941420506',
  businessId: '7d1c239a-1111-4222-8333-944455556666',
  title: '테스트 챌린지',
  organizer: '주최 기관',
  eligibility: '누구나',
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  posterUrl: '/poster.png',
  recruitMethod: 'seMOchall',
  price: 0,
  category: '개발',
  capacity: 4,
  description: '상세 설명',
};

function setChallengeQueries() {
  vi.mocked(generated.useGetChallenge).mockReturnValue({
    data: { status: 200, data: CHALLENGE },
  } as never);
  vi.mocked(generated.useListTeams).mockReturnValue({ data: { data: [] } } as never);
  vi.mocked(generated.useListSimilarChallenges).mockReturnValue({
    data: { status: 200, data: [] },
  } as never);
}

function scrollIntro(introInView: boolean) {
  act(() => {
    for (const observer of observers) observer.trigger(introInView);
  });
}

const posterAlt = () => screen.queryByAltText(`${CHALLENGE.title} 포스터`);

describe('ContestDetailPage 사이드바 포스터', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it('상세 진입 시 조회 기록을 한 번만 보내고, 다시 렌더링돼도 재전송하지 않는다', () => {
    const { rerender } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    rerender(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(recordViewMutate).toHaveBeenCalledTimes(1);
    expect(recordViewMutate).toHaveBeenCalledWith({ id: CHALLENGE.id });
  });

  it('Intro가 화면에 보이면 사이드바에 포스터를 표시하지 않는다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(posterAlt()).toBeNull();
  });

  it('Intro가 화면에서 사라지면 사이드바에 포스터를 표시한다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    scrollIntro(false);
    expect(posterAlt()).not.toBeNull();
  });

  it('다시 스크롤해 Intro가 보이면 포스터를 다시 숨긴다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    scrollIntro(false);
    expect(posterAlt()).not.toBeNull();
    scrollIntro(true);
    expect(posterAlt()).toBeNull();
  });

  it('팀모집 탭에서는 포스터를 표시하지 않는다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} teamTab />);
    scrollIntro(false);
    expect(posterAlt()).toBeNull();
  });
});

describe('ContestDetailPage 상세 포스터 소스', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it('thumbnailUrl이 있어도 상단 커버는 잘리지 않은 원본 posterUrl을 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, thumbnailUrl: '/thumb.webp' } },
    } as never);
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(container.querySelector('.cover img')?.getAttribute('src')).toBe('/poster.png');
  });

  it('posterUrl이 없으면 상단 커버가 thumbnailUrl로 폰백한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, posterUrl: null, thumbnailUrl: '/thumb.webp' } },
    } as never);
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(container.querySelector('.cover img')?.getAttribute('src')).toBe('/thumb.webp');
  });

  it('사이드바 포스터도 원본 posterUrl을 우선 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, thumbnailUrl: '/thumb.webp' } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    scrollIntro(false);
    expect(posterAlt()?.getAttribute('src')).toBe('/poster.png');
  });

  it('비즈가 입력한 홈페이지 링크를 새 탭 링크로 표시하고 비-http(s) 값은 링크로 열지 않는다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: { ...CHALLENGE, homepageUrl: 'https://example.com/contest' },
      },
    } as never);
    const { unmount } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const link = screen.getAllByRole('link', { name: 'https://example.com/contest' })[0]!;
    expect(link.getAttribute('href')).toBe('https://example.com/contest');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    unmount();

    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: { ...CHALLENGE, homepageUrl: 'javascript:alert(1)' },
      },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getAllByText('javascript:alert(1)')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'javascript:alert(1)' })).toBeNull();
  });

  it('흐린 포스터 배경 없이 흰 배경으로 렌더한다', () => {
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(container.querySelector('.backdrop')).toBeNull();
  });

  it('포스터를 클릭하면 확대 모달이 열리고 닫기 버튼·Escape·배경 클릭으로 닫으며 포커스를 복원한다', () => {
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const zoomTrigger = container.querySelector<HTMLButtonElement>('.cover-zoom')!;
    zoomTrigger.focus();
    fireEvent.click(zoomTrigger);

    expect(screen.getByRole('dialog', { name: '포스터 확대 보기' })).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    const closeButton = screen.getByRole('button', { name: '포스터 확대 닫기' });
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '포스터 확대 보기' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(zoomTrigger);

    fireEvent.click(zoomTrigger);
    fireEvent.click(screen.getByRole('button', { name: '포스터 확대 닫기' }));
    expect(screen.queryByRole('dialog', { name: '포스터 확대 보기' })).toBeNull();

    fireEvent.click(zoomTrigger);
    fireEvent.mouseDown(screen.getByRole('dialog', { name: '포스터 확대 보기' }).parentElement!);
    expect(screen.queryByRole('dialog', { name: '포스터 확대 보기' })).toBeNull();

    fireEvent.click(zoomTrigger);
    scrollIntro(false);
    const sidebarPoster = screen.getByAltText(`${CHALLENGE.title} 포스터`);
    fireEvent.click(sidebarPoster.closest('button')!);
    expect(screen.getByRole('dialog', { name: '포스터 확대 보기' })).toBeTruthy();
  });

  it('모달이 열린 채 언마운트되면 body 스크롤 잠금을 해제한다', () => {
    const { container, unmount } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    fireEvent.click(container.querySelector<HTMLButtonElement>('.cover-zoom')!);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('ContestDetailPage 비즈 입력 정보 표시', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
  });

  afterEach(() => cleanup());

  it('toSafeHttpUrl은 http(s)만 허용하고 javascript:·data: URL은 차단한다', () => {
    expect(toSafeHttpUrl('https://example.com/apply')).toBe('https://example.com/apply');
    expect(toSafeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(toSafeHttpUrl('data:text/html,x')).toBeUndefined();
    expect(toSafeHttpUrl('https://')).toBeUndefined();
  });

  it('주최·주관·협찬·후원·기관유형·상금·모집방법·링크·문의처를 대회 요약에 모두 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...CHALLENGE,
          host: '세모주최',
          organizerType: '공공기관',
          supervisor: '세모주관',
          sponsor: '세모협찬',
          supporter: '세모후원',
          prizeAmount: 500,
          price: 10000,
          feePaymentMethod: 'external_link',
          recruitMethod: 'external',
          recruitUrl: 'https://example.com/apply',
          feePaymentUrl: 'https://example.com/pay',
          inquiryContact: '02-1234-5678',
        },
      },
    } as never);
    vi.mocked(generated.useListTeams).mockReturnValue({ data: { data: [] } } as never);
    vi.mocked(generated.useListSimilarChallenges).mockReturnValue({
      data: { status: 200, data: [] },
    } as never);

    render(<ContestDetailPage challengeId={CHALLENGE.id} />);

    expect(screen.getAllByText('주최').length).toBeGreaterThan(0);
    expect(screen.getAllByText('주최기관 유형')).toHaveLength(2);
    expect(screen.getAllByText('공공기관')).toHaveLength(2);
    expect(screen.getAllByText('세모주관')).toHaveLength(2);
    expect(screen.getAllByText('세모협찬')).toHaveLength(2);
    expect(screen.getAllByText('세모후원')).toHaveLength(2);
    expect(screen.getAllByText('500만원')).toHaveLength(2);
    expect(screen.getAllByText('10,000원 (자체 결제 링크)')).toHaveLength(2);
    expect(screen.getAllByText('모집방법')).toHaveLength(2);
    expect(screen.getAllByText('외부 링크 신청')).toHaveLength(2);
    expect(screen.getAllByText('문의 연락처').length).toBeGreaterThan(0);
    expect(screen.getAllByText('02-1234-5678').length).toBeGreaterThan(0);

    const applyLink = screen.getAllByRole('link', { name: 'https://example.com/apply' })[0]!;
    expect(applyLink.getAttribute('target')).toBe('_blank');
    expect(applyLink.getAttribute('rel')).toContain('noopener');
    expect(screen.getAllByRole('link', { name: 'https://example.com/pay' })).toHaveLength(2);
  });

  it('seMOchall 공고는 모집방법을 세모챌 내 신청으로 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: CHALLENGE },
    } as never);
    vi.mocked(generated.useListTeams).mockReturnValue({ data: { data: [] } } as never);
    vi.mocked(generated.useListSimilarChallenges).mockReturnValue({
      data: { status: 200, data: [] },
    } as never);

    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getAllByText('세모챌 내 신청')).toHaveLength(2);
  });

  it('비-http(s) 링크는 요약·신청 CTA·참가비 안내 어디에도 앵커로 렌더링하지 않는다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...CHALLENGE,
          recruitMethod: 'external',
          recruitUrl: 'javascript:alert(1)',
          price: 5000,
          feePaymentMethod: 'external_link',
          feePaymentUrl: 'javascript:alert(2)',
        },
      },
    } as never);
    vi.mocked(generated.useListTeams).mockReturnValue({ data: { data: [] } } as never);
    vi.mocked(generated.useListSimilarChallenges).mockReturnValue({
      data: { status: 200, data: [] },
    } as never);

    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);

    expect(screen.getAllByText('javascript:alert(1)')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'javascript:alert(1)' })).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    for (const button of screen.getAllByRole('button', { name: '참가 신청하기' })) {
      expect(button.hasAttribute('disabled')).toBe(true);
    }
    expect(screen.queryByText('참가비 결제하러 가기')).toBeNull();
  });

  it('헤더 자격/대상 라벨과 값을 14px 이상(bodySmall)으로 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: CHALLENGE },
    } as never);
    vi.mocked(generated.useListTeams).mockReturnValue({ data: { data: [] } } as never);
    vi.mocked(generated.useListSimilarChallenges).mockReturnValue({
      data: { status: 200, data: [] },
    } as never);

    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const facts = container.querySelector('.facts')!;
    const baseSize = Number(/calc\((\d+)px/.exec(textStyle.bodySmall.fontSize)?.[1]);
    expect(baseSize).toBeGreaterThanOrEqual(14);
    expect(getComputedStyle(facts.querySelector('dt')!).fontSize).toBe(
      textStyle.bodySmall.fontSize,
    );
    expect(getComputedStyle(facts.querySelector('dd')!).fontSize).toBe(
      textStyle.bodySmall.fontSize,
    );
  });
});

describe('ContestDetailPage 헤더 정보', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  const factsOf = (container: HTMLElement) =>
    Object.fromEntries(
      [...container.querySelectorAll('.facts > div')].map((row) => [
        row.querySelector('dt')!.textContent,
        row.querySelector('dd')!.textContent,
      ]),
    );

  it('공고 등록 때 입력한 정보를 소개만 빼고 헤더에 표시하고, 행사 기간은 접수기간 바로 뒤에 둔다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...CHALLENGE,
          targets: ['대학생'],
          eventStartDate: '2026-11-01',
          eventEndDate: '2026-11-02',
          organizerType: '기타',
          prizeAmount: 500,
          price: 10000,
          feePaymentMethod: 'bank_transfer',
          feeBankName: '국민은행',
          feeAccountNumber: '123-456',
          feeAccountHolder: '세모챌',
          topics: ['웹툰'],
          supervisor: '세모주관',
          sponsor: '세모협찬',
          supporter: '세모후원',
          homepageUrl: 'https://example.com/contest',
          inquiryContact: '02-1234-5678',
          summary: '한 줄 소개',
          hashtags: ['#웹툰', '#취업'],
          attachments: [{ fileId: 'f1', name: '요강.pdf' }],
        },
      },
    } as never);
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const facts = factsOf(container);
    expect(Object.keys(facts).slice(0, 3)).toEqual(['자격 / 대상', '접수기간', '행사 기간']);
    expect(facts).not.toHaveProperty('소개');
    expect(facts).toMatchObject({
      '자격 / 대상': '대학생',
      '행사 기간': '2026.11.01 ~ 2026.11.02',
      '주최기관 유형': '기타',
      '총 상금': '500만원',
      참가비: '10,000원 (계좌 입금)',
      '납부 계좌': '국민은행 123-456 (예금주 세모챌)',
      분야: '개발',
      주제: '웹툰',
      주관: '세모주관',
      협찬: '세모협찬',
      후원: '세모후원',
      모집방법: '세모챌 내 신청',
      홈페이지: 'https://example.com/contest',
      '문의 연락처': '02-1234-5678',
      해시태그: '#웹툰 #취업',
      첨부파일: '요강.pdf',
    });
    expect(container.querySelector('.facts a')!.getAttribute('href')).toBe(
      'https://example.com/contest',
    );
  });

  it('입력하지 않은 항목은 헤더에 표시하지 않는다', () => {
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(Object.keys(factsOf(container))).toEqual([
      '자격 / 대상',
      '접수기간',
      '참가비',
      '분야',
      '모집방법',
    ]);
  });
});

describe('ContestDetailPage 기업 프로필 진입점', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it('주최 표시가 등록 기업의 공개 프로필 링크로 연결된다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const link = screen.getByRole('link', { name: CHALLENGE.organizer });
    expect(link.getAttribute('href')).toBe(`/businesses/${CHALLENGE.businessId}`);
  });

  it('은행과 예금주가 비어 있으면 헤더와 납부 안내에 계좌번호만 표시한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...CHALLENGE,
          price: 15000,
          feePaymentMethod: 'bank_transfer',
          feeBankName: null,
          feeAccountNumber: '123-456',
          feeAccountHolder: null,
        },
      },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getByRole('heading', { name: '참가비 납부' })).toBeTruthy();
    expect(screen.getAllByText('123-456')).toHaveLength(2);
  });
  it('계좌 입금으로 참가비를 받는 챌린지는 정보 탭에 납부 계좌를 안내한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: {
        status: 200,
        data: {
          ...CHALLENGE,
          price: 15000,
          feePaymentMethod: 'bank_transfer',
          feeBankName: '국민은행',
          feeAccountNumber: '123-456',
          feeAccountHolder: '세모챌',
        },
      },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getByRole('heading', { name: '참가비 납부' })).toBeTruthy();
    expect(screen.getAllByText('국민은행 123-456 (예금주 세모챌)')).toHaveLength(2);
  });

  it('세모챌 결제·무료 챌린지는 납부 안내를 표시하지 않는다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.queryByRole('heading', { name: '참가비 납부' })).toBeNull();
  });

  it('businessId가 없는 챌린지는 주최가 링크가 아니라 일반 텍스트로 표시된다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, businessId: undefined } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.queryByRole('link', { name: CHALLENGE.organizer })).toBeNull();
    expect(screen.getAllByText(CHALLENGE.organizer).length).toBeGreaterThan(0);
  });
});

describe('ContestDetailPage 실시간 관심 현황 섹션', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it('실제 챌린지 정보 탭에 관심 현황 섹션을 노출한다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const section = screen.getByTestId('interest-stats');
    expect(section.getAttribute('data-challenge-id')).toBe(CHALLENGE.id);
  });

  it('팀모집 탭에는 관심 현황 섹션을 노출하지 않는다', () => {
    render(<ContestDetailPage challengeId={CHALLENGE.id} teamTab />);
    expect(screen.queryByTestId('interest-stats')).toBeNull();
  });
});

describe('ContestDetailPage 마감 챌린지 CTA', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it('마감된 챌린지는 신청과 팀 구하기 버튼을 비활성화하고 링크를 렌더하지 않는다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, endDate: '2020-10-31' } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);

    expect(screen.getByRole('button', { name: '참가 신청하기' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(
      screen.getByRole('button', { name: '이 챌린지 팀 구하기' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByRole('button', { name: '참가 신청하기' }).closest('a')).toBeNull();
    expect(screen.getByRole('button', { name: '이 챌린지 팀 구하기' }).closest('a')).toBeNull();
  });

  it('상태가 closed인 챌린지도 마감일과 무관하게 CTA를 비활성화한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, endDate: '2030-10-31', status: 'closed' } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);

    expect(screen.getByRole('button', { name: '참가 신청하기' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(
      screen.getByRole('button', { name: '이 챌린지 팀 구하기' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('마감된 챌린지는 스크롤 후 고정 신청 버튼도 비활성화하고 링크를 렌더하지 않는다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, endDate: '2020-10-31' } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    scrollIntro(false);

    const applyButtons = screen.getAllByRole('button', { name: '참가 신청하기' });
    expect(applyButtons).toHaveLength(2);
    for (const button of applyButtons) {
      expect(button.hasAttribute('disabled')).toBe(true);
      expect(button.closest('a')).toBeNull();
    }
  });

  it('진행 중 챌린지는 신청과 팀 구하기 링크를 유지한다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, endDate: '2030-10-31' } },
    } as never);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);

    expect(screen.getByRole('link', { name: '참가 신청하기' }).getAttribute('href')).toBe(
      `/applications/new?challenge=${CHALLENGE.id}`,
    );
    expect(screen.getByRole('link', { name: '이 챌린지 팀 구하기' }).getAttribute('href')).toBe(
      `/teams/new?challengeId=${CHALLENGE.id}`,
    );
  });
});

const TEAM = {
  id: '3f6b34db-ab07-4ab0-9242-6ed941420507',
  title: '주말 러너스',
  challengeTitle: CHALLENGE.title,
  challengePosterUrl: '/team-poster.png',
  openRoles: [{ role: '디자이너', count: 1 }],
  filledRoles: ['개발자'],
};

describe('ContestDetailPage 모집 중인 팀 섹션', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  function setTeams(teams: unknown[]) {
    vi.mocked(generated.useListTeams).mockReturnValue({
      data: { data: teams },
      isPending: false,
    } as never);
  }

  it('정보 탭 하단에 모집 중인 팀 카드를 표시한다', () => {
    setTeams([TEAM]);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getByText('모집 중인 팀')).not.toBeNull();
    expect(screen.getByText('주말 러너스')).not.toBeNull();
  });

  it('정보 탭 팀 섹션은 최대 6개까지만 표시한다', () => {
    setTeams(Array.from({ length: 7 }, (_, i) => ({ ...TEAM, id: `team-${i}`, title: `팀 ${i}` })));
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(container.querySelectorAll('[data-component="team-card"]')).toHaveLength(6);
  });

  it('모집 중인 팀이 없으면 빈 안내 없이 섹션 자체를 표시하지 않는다', () => {
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.queryByText('모집 중인 팀')).toBeNull();
    expect(screen.queryByText('아직 모집 중인 팀이 없어요.')).toBeNull();
    expect(container.querySelector('[data-component="team-card"]')).toBeNull();
  });

  it('팀 섹션의 더보기 링크는 이 챌린지의 팀모집 탭으로 연결된다', () => {
    setTeams([TEAM]);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    const hrefs = screen
      .getAllByRole('link', { name: '더보기 →' })
      .map((link) => link.getAttribute('href'));
    expect(hrefs).toContain(`/contests/${CHALLENGE.id}/teams`);
  });

  it('챌린지를 불러오기 전에는 목데이터로 채우지 않고 로딩 안내만 보인다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({ data: undefined } as never);
    setTeams([TEAM]);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.getByText('챌린지를 불러오는 중이에요')).not.toBeNull();
    expect(screen.queryByText('주말 러너스')).toBeNull();
  });

  it('팀 목록을 불러오는 동안에는 섹션을 표시하지 않는다', () => {
    vi.mocked(generated.useListTeams).mockReturnValue({
      data: undefined,
      isPending: true,
    } as never);
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    expect(screen.queryByText('모집 중인 팀')).toBeNull();
    expect(container.querySelector('[data-component="team-card"]')).toBeNull();
  });

  it('팀모집 탭도 최대 6개까지만 표시한다', () => {
    setTeams(Array.from({ length: 7 }, (_, i) => ({ ...TEAM, id: `team-${i}`, title: `팀 ${i}` })));
    const { container } = render(<ContestDetailPage challengeId={CHALLENGE.id} teamTab />);
    expect(container.querySelectorAll('[data-component="team-card"]')).toHaveLength(6);
  });

  it('팀모집 탭에서는 팀 그리드만 표시하고 하단 팀 섹션은 표시하지 않는다', () => {
    setTeams([TEAM]);
    render(<ContestDetailPage challengeId={CHALLENGE.id} teamTab />);
    expect(screen.getByText('주말 러너스')).not.toBeNull();
    expect(screen.queryByText('모집 중인 팀')).toBeNull();
  });
});

describe('ContestDetailPage 캘린더에 추가', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observers = [];
    setChallengeQueries();
  });

  afterEach(() => cleanup());

  it("'캘린더에 추가' 클릭 시 접수기간 전체를 담은 Google 캘린더 링크를 새 탭으로 연다", () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    fireEvent.click(screen.getByRole('button', { name: /캘린더에 추가/ }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    const opened = new URL(openSpy.mock.calls[0][0] as string);
    expect(opened.origin + opened.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(opened.searchParams.get('action')).toBe('TEMPLATE');
    expect(opened.searchParams.get('text')).toBe('[접수기간] 테스트 챌린지');
    expect(opened.searchParams.get('dates')).toBe('20261001/20261101');
    expect(opened.searchParams.get('ctz')).toBe('Asia/Seoul');
    openSpy.mockRestore();
  });

  it('접수 시작일이 없으면 마감일 하루 일정 링크를 연다', () => {
    vi.mocked(generated.useGetChallenge).mockReturnValue({
      data: { status: 200, data: { ...CHALLENGE, startDate: undefined } },
    } as never);
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<ContestDetailPage challengeId={CHALLENGE.id} />);
    fireEvent.click(screen.getByRole('button', { name: /캘린더에 추가/ }));
    const opened = new URL(openSpy.mock.calls[0][0] as string);
    expect(opened.searchParams.get('dates')).toBe('20261031/20261101');
    openSpy.mockRestore();
  });
});
