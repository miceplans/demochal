import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@emotion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { Content, FormContent, MyShell, UserShell } from './UserShell';

const mocks = vi.hoisted(() => ({
  auth: undefined as
    { status: number; data: { name?: string | null; profileImageUrl?: string | null } } | undefined,
  logoutSession: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('@/features/auth/AuthProvider', () => import('@/test/auth-mock'));
vi.mock('@/features/auth/session', () => ({
  useLogout: () => mocks.logoutSession,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: mocks.replace }),
}));
vi.mock('@semochal/api-client', () => ({
  generated: { useGetMyAuthInfo: () => ({ data: mocks.auth }) },
}));
vi.mock('@/lib/useNotificationStream', () => ({ useNotificationStream: vi.fn() }));

function emotionCss() {
  return Array.from(document.querySelectorAll('style[data-emotion]'))
    .map((node) => node.textContent ?? '')
    .join('\n');
}

describe('Content size variants', () => {
  afterEach(cleanup);

  it('renders the default 1200px container when size is omitted', () => {
    render(<Content>본문</Content>);
    expect(emotionCss()).toContain('min(1200px, calc(100% - 48px))');
  });

  it('renders the medium 720px container for the medium size', () => {
    render(<Content size="medium">본문</Content>);
    expect(emotionCss()).toContain('min(720px, calc(100% - 48px))');
  });

  it('renders the narrow 640px container for the narrow size', () => {
    render(<Content size="narrow">본문</Content>);
    expect(emotionCss()).toContain('min(640px, calc(100% - 48px))');
  });

  it('keeps the shared mobile gutter for every size', () => {
    render(<Content size="narrow">본문</Content>);
    const css = emotionCss();
    expect(css).toContain('@media (max-width: 480px)');
    expect(css).toContain('width:100%');
    expect(css).toContain('padding:24px 16px');
  });
});

describe('FormContent', () => {
  afterEach(cleanup);

  it('renders a form element with the shared container rules', () => {
    const { container } = render(<FormContent size="narrow">폼</FormContent>);
    expect(container.querySelector('form')).toBeTruthy();
    const css = emotionCss();
    expect(css).toContain('min(640px, calc(100% - 48px))');
    expect(css).toContain('padding:24px 16px');
  });
});

describe('데스크톱 헤더 주 나브바', () => {
  afterEach(cleanup);

  it('공통 검색창에 세모챌 안내 문구를 표시한다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    expect(
      screen.getByRole('textbox', { name: '챌린지, 팀, 분야 검색' }).getAttribute('placeholder'),
    ).toBe('세상의 모든 챌린지, 세모챌');
  });

  it('주 나브바 링크를 16px로 렌더링한다', () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const navLink = container.querySelector('header nav a');
    expect(navLink).toBeTruthy();
    // 모바일 +1px 스위치(#1230)의 calc가 붙지만 데스크톱 유효값은 fallback 0px로 16px다.
    expect(getComputedStyle(navLink as HTMLElement).fontSize).toBe(
      'calc(16px + var(--mobile-font-bump, 0px))',
    );
  });

  it('nav 호버·현재 페이지는 배경·테두리 없이 파란 글자이고 검색창 포커스는 파란 강조를 가진다', () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const nav = container.querySelector('header nav')!;
    const navRules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
      .filter((rule) =>
        Array.from(nav.classList).some((name) => rule.selectorText.includes(`.${name}`)),
      );
    const hoverRule = navRules.find((rule) => rule.selectorText.includes(':hover'));
    expect(hoverRule).toBeTruthy();
    expect(hoverRule!.style.background).toBe('');
    expect(hoverRule!.style.boxShadow).toBe('');
    expect(hoverRule!.selectorText).toContain('aria-current');
    expect(['#006fff', 'rgb(0, 111, 255)']).toContain(hoverRule!.style.color);

    const css = emotionCss();
    expect(css).toContain(':focus-within');
    expect(css).toContain('border-color:#006fff');
  });
});

describe('모바일 헤더', () => {
  afterEach(cleanup);

  it('모바일에서 상단에 sticky로 고정되고 불투명 배경을 가진다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const css = emotionCss();
    // UserShell에서 position:sticky는 모바일 헤더뿐이다(#1239).
    expect(css).toContain('position:sticky');
    expect(css).toContain('top:0');
    expect(css).toContain('z-index:20');
    expect(css).toContain('background:#fff');
  });
});

describe('공개 푸터 정책 링크', () => {
  afterEach(cleanup);

  it('모바일에서도 푸터를 숨기지 않는다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const footerClass = screen.getByRole('contentinfo').classList;
    const mobileRules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
      .filter((rule) => rule.conditionText.includes('max-width: 480px'))
      .flatMap((rule) => Array.from(rule.cssRules) as CSSStyleRule[])
      .filter((rule) => Array.from(footerClass).some((name) => rule.selectorText === `.${name}`));

    expect(mobileRules.length).toBeGreaterThan(0);
    expect(mobileRules.some((rule) => rule.style.display === 'none')).toBe(false);
  });

  it('사업자 정보를 접고 펼칠 수 있다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const toggle = screen.getByText('사업자 정보');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('환불 정책 페이지 링크를 포함한다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: '환불 정책' }).getAttribute('href')).toBe(
      '/refund-policy',
    );
  });

  it('가입 동의 문서 링크를 포함한다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: '개인정보 수집·이용 동의' }).getAttribute('href')).toBe(
      '/privacy-consent',
    );
    expect(screen.getByRole('link', { name: '마케팅 정보 수신 동의' }).getAttribute('href')).toBe(
      '/marketing-consent',
    );
    expect(
      screen.getByRole('link', { name: '개인정보 제3자 제공 동의' }).getAttribute('href'),
    ).toBe('/application-consent');
    expect(screen.getByText('(주)마이스플랜즈 | 대표 유철한')).not.toBeNull();
    expect(screen.getByText('호스팅 제공자 Amazon Web Services')).not.toBeNull();
  });

  it('푸터에서 네이버 블로그를 새 창으로 연다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    const link = screen.getByRole('link', { name: '네이버 블로그' });
    expect(link.getAttribute('href')).toContain('blogId=miceplans2012');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('푸터에 마이스플랜즈 광고 배너를 노출하지 않는다', () => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    expect(screen.queryByRole('link', { name: '마이스플랜즈 홈페이지 새 탭에서 열기' })).toBeNull();
    expect(screen.queryByAltText('MICE PLANS 행사, 해커톤 대행 문의')).toBeNull();
  });
});

describe('로그인 사용자 프로필 아바타', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { status: 200, data: { name: '홍길동', profileImageUrl: null } };
  });

  afterEach(cleanup);

  it('주 나브바는 대외활동 탭을 노출하고 최근 본 공모전은 MY 메뉴에만 둔다', () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <>
          <UserShell footer={false} navigation={false}>
            <div />
          </UserShell>
          <MyShell title="MY">
            <div />
          </MyShell>
        </>
      </ThemeProvider>,
    );

    const navLinks = [...container.querySelectorAll('header nav a')].map((link) => [
      link.textContent,
      link.getAttribute('href'),
    ]);
    expect(navLinks).toEqual([
      ['챌린지 탐색', '/explore'],
      ['팀 탐색', '/teams'],
      ['팀원 찾기', '/people'],
      ['대외활동', '/categories/extracurricular'],
    ]);
    expect(container.querySelectorAll('aside a[href="/my/recent"]')).toHaveLength(1);
  });

  it('저장된 사진을 데스크톱 헤더와 MY 사이드바에 표시한다', () => {
    mocks.auth = {
      status: 200,
      data: { name: '홍길동', profileImageUrl: 'https://cdn.test/profile.webp' },
    };
    const { container } = render(
      <ThemeProvider theme={theme}>
        <>
          <UserShell footer={false} navigation={false}>
            <div />
          </UserShell>
          <MyShell title="MY">
            <div />
          </MyShell>
        </>
      </ThemeProvider>,
    );

    const avatars = container.querySelectorAll(
      'a[href="/my"] img[src="https://cdn.test/profile.webp"]',
    );
    expect(avatars).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: '내 프로필' })[0]?.getAttribute('href')).toBe('/my');
  });

  it('사진이 없으면 기존 헤더 아이콘과 MY 기본 프로필 이미지를 보여준다', () => {
    const { container } = render(
      <>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
        <MyShell title="MY">
          <div />
        </MyShell>
      </>,
    );

    expect(screen.getByAltText('프로필').getAttribute('src')).toBe('/assets/icons/profile.webp');
    expect(container.querySelector('aside a[href="/my"] img')?.getAttribute('src')).toBe(
      '/assets/default-profile.webp',
    );
  });

  it('로그인 시 헤더 오른쪽은 알림·로그아웃 아이콘·프로필 순이고 프로필이 맨 오른쪽이다', () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );
    const logout = screen.getByRole('button', { name: '로그아웃' });
    expect(logout.querySelector('svg')).not.toBeNull();
    const actions = [...(logout.parentElement?.children ?? [])];
    expect(actions.at(-1)?.getAttribute('aria-label')).toBe('내 프로필');
    expect(actions.indexOf(logout)).toBe(actions.length - 2);
    expect(container.querySelector('header a[aria-label="알림"]')).not.toBeNull();
  });

  it('로그인 시 로그아웃 버튼을 누르면 로그아웃 세션 정리 후 홈으로 이동한다', async () => {
    mocks.logoutSession.mockImplementation(async (afterLogout?: () => void) => {
      afterLogout?.();
    });
    const user = userEvent.setup();
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: '로그아웃' }));

    await waitFor(() => expect(mocks.logoutSession).toHaveBeenCalledTimes(1));
    expect(mocks.replace).toHaveBeenCalledWith('/');
  });

  it('로그아웃 진행 중에는 버튼을 비활성화하고 실패하면 다시 활성화한다', async () => {
    let rejectLogout!: (reason?: unknown) => void;
    mocks.logoutSession.mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          rejectLogout = reject;
        }),
    );
    const user = userEvent.setup();
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: '로그아웃' }));

    const pendingButton = await screen.findByRole('button', { name: '로그아웃 중…' });
    expect(pendingButton.hasAttribute('disabled')).toBe(true);

    rejectLogout(new Error('network error'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '로그아웃' }).hasAttribute('disabled')).toBe(false),
    );
  });

  it('비로그인 시에는 로그아웃 버튼을 보여주지 않는다', () => {
    mocks.auth = undefined;
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );

    expect(screen.queryByRole('button', { name: '로그아웃' })).toBeNull();
  });

  it('인증 정보를 아직 받지 못했으면 로그인 진입점과 MY 기본 프로필 이미지를 유지한다', () => {
    mocks.auth = undefined;
    const { container } = render(
      <ThemeProvider theme={theme}>
        <>
          <UserShell footer={false} navigation={false}>
            <div />
          </UserShell>
          <MyShell title="MY">
            <div />
          </MyShell>
        </>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: '로그인/회원가입' }).getAttribute('href')).toBe(
      '/login',
    );
    expect(container.querySelector('aside a[href="/my"] img')?.getAttribute('src')).toBe(
      '/assets/default-profile.webp',
    );
  });
});
