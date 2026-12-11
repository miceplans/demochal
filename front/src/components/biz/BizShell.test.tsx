import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BizFooter, BizNavProvider, BizSidebar, isMenuActive } from './BizShell';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  logoutMutate: vi.fn(),
  auth: undefined as
    { status: number; data: { name: string; profileImageUrl?: string | null } } | undefined,
  business: undefined as
    | {
        status: number;
        data: { name: string; logoImageFileId?: string; verificationStatus?: string };
      }
    | undefined,
  logoFile: undefined as { status: number; data: { url?: string | null } } | undefined,
}));

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('next/navigation', () => ({
  usePathname: () => '/biz/dashboard',
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock('@semochal/api-client', () => ({
  generated: {
    useGetMyAuthInfo: () => ({ data: mocks.auth }),
    useFindMyBusiness: () => ({ data: mocks.business }),
    useGetFile: (id: string) => ({ data: id ? mocks.logoFile : undefined }),
  },
}));
vi.mock('@/features/auth/session', () => ({ useLogout: () => mocks.logoutMutate }));

function renderSidebar() {
  return render(
    <BizNavProvider base="/biz">
      <BizSidebar />
    </BizNavProvider>,
  );
}

const profileAvatar = (container: HTMLElement) =>
  container.querySelector('a[aria-label="내 프로필"] img');

describe('BizSidebar 프로필 아바타', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { status: 200, data: { name: '기업 담당자', profileImageUrl: null } };
    mocks.business = { status: 200, data: { name: '예시 기업' } };
    mocks.logoFile = undefined;
  });

  it('기업 로고가 있으면 로고 이미지를 표시한다', () => {
    mocks.business = {
      status: 200,
      data: { name: '예시 기업', logoImageFileId: 'logo-file' },
    };
    mocks.logoFile = { status: 200, data: { url: 'https://cdn.test/logo.png' } };

    const { container } = renderSidebar();
    const avatar = profileAvatar(container);

    expect(avatar).not.toBeNull();
    expect(avatar?.getAttribute('src')).toBe('https://cdn.test/logo.png');
    expect(screen.queryByText('기')).toBeNull();
  });

  it('로고가 없으면 내 프로필 이미지를 표시한다', () => {
    mocks.auth = {
      status: 200,
      data: { name: '기업 담당자', profileImageUrl: 'https://cdn.test/me.png' },
    };

    const { container } = renderSidebar();
    const avatar = profileAvatar(container);

    expect(avatar?.getAttribute('src')).toBe('https://cdn.test/me.png');
  });

  it('로고 파일을 아직 못 불러왔으면 프로필 이미지로 폰백한다', () => {
    mocks.business = {
      status: 200,
      data: { name: '예시 기업', logoImageFileId: 'logo-file' },
    };
    mocks.auth = {
      status: 200,
      data: { name: '기업 담당자', profileImageUrl: 'https://cdn.test/me.png' },
    };

    const { container } = renderSidebar();

    expect(profileAvatar(container)?.getAttribute('src')).toBe('https://cdn.test/me.png');
  });

  it('로고와 프로필 이미지가 모두 없으면 이름 첫 글자를 표시한다', () => {
    const { container } = renderSidebar();

    expect(profileAvatar(container)).toBeNull();
    expect(screen.getByText('기')).not.toBeNull();
  });

  it('기존 사이드바 동작에 회귀가 없다', async () => {
    const user = userEvent.setup();
    renderSidebar();

    // 현재 경로(/biz/dashboard) 메뉴가 활성 상태다.
    expect(screen.getByRole('link', { name: '대시보드' }).getAttribute('aria-current')).toBe(
      'page',
    );
    // 로그아웃 버튼이 동작한다.
    await user.click(screen.getByRole('button', { name: '로그아웃' }));
    expect(mocks.logoutMutate).toHaveBeenCalled();
  });

  it('사이드바 로고는 세모챌 메인 사이트로 이동한다', () => {
    renderSidebar();

    expect(screen.getByRole('link', { name: '세모챌 홈' }).getAttribute('href')).toBe(
      'https://www.semochall.com',
    );
  });
});

describe('BizFooter 정책 링크', () => {
  afterEach(cleanup);

  function renderFooter(isBz = false) {
    return render(
      <BizNavProvider base="/biz" isBz={isBz}>
        <BizFooter />
      </BizNavProvider>,
    );
  }

  it('공통 법적 고지 링크를 제공한다', () => {
    renderFooter();

    expect(screen.getByRole('link', { name: '개인정보처리방침' }).getAttribute('href')).toBe(
      '/biz/privacy',
    );
    expect(screen.getByRole('link', { name: '이용약관' }).getAttribute('href')).toBe('/biz/terms');
    expect(screen.getByRole('link', { name: '환불 정책' }).getAttribute('href')).toBe(
      '/biz/refund-policy',
    );
    expect(
      screen.getByRole('link', { name: '기관회원 정보 수집·이용 동의' }).getAttribute('href'),
    ).toBe('/biz/business-info-consent');
    expect(screen.getByText('(주)마이스플랜즈 | 대표 유철한')).not.toBeNull();
    expect(screen.getByText('호스팅 제공자 Amazon Web Services')).not.toBeNull();
  });

  it('biz 호스트는 요금 안내만 보여 주고 광고 문서 링크는 숨긴다', () => {
    renderFooter(false);

    expect(screen.getByRole('link', { name: '요금 안내' }).getAttribute('href')).toBe(
      '/biz/pricing',
    );
    expect(screen.queryByRole('link', { name: '광고 운영정책' })).toBeNull();
    expect(screen.queryByRole('link', { name: '상품 설명' })).toBeNull();
  });

  it('bz 호스트는 광고 운영정책·상품 설명을 보여 준다', () => {
    renderFooter(true);

    expect(screen.getByRole('link', { name: '광고 운영정책' }).getAttribute('href')).toBe(
      '/biz/advertising',
    );
    expect(screen.getByRole('link', { name: '상품 설명' }).getAttribute('href')).toBe(
      '/biz/advertising/products',
    );
    expect(screen.queryByRole('link', { name: '요금 안내' })).toBeNull();
  });
});

describe('isMenuActive 메뉴 별칭', () => {
  it('신청자 응답(/applications) 화면은 자체 메뉴가 활성이고 공고 관리는 아니다', () => {
    expect(isMenuActive('/applications', '/applications')).toBe(true);
    expect(isMenuActive('/applications/ch-1', '/applications')).toBe(true);
    expect(isMenuActive('/applications', '/postings')).toBe(false);
  });

  it('공고 등록·상세 화면에서도 공고 관리 메뉴가 활성 상태다', () => {
    expect(isMenuActive('/postings/new', '/postings')).toBe(true);
    expect(isMenuActive('/postings/ch-1', '/postings')).toBe(true);
  });

  it('별칭이 없는 다른 화면에서는 공고 관리 메뉴가 활성 상태가 아니다', () => {
    expect(isMenuActive('/billing', '/postings')).toBe(false);
  });
});
