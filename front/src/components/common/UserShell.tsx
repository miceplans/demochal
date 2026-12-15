'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Global } from '@emotion/react';
import styled from '@emotion/styled';
import { colors as c, shadows as s, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { DefaultAvatarIcon, Icon, Row, MobileOnly, Input, Button } from './Primitives';
import { useUserStore } from '@/stores/useUserStore';
import { useNotificationStream } from '@/lib/useNotificationStream';
import { MegaMenu, type MegaMenuTab } from './MegaMenu';
import { themeHref } from '@/components/categories/challenge-themes';
import { useAuth } from '@/features/auth/AuthProvider';
import { useLogout } from '@/features/auth/session';
import { hasInAppHistory } from '@/lib/navigation-history';

const Brand = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  ...textStyle.display,
  whiteSpace: 'nowrap',
});
export function Logo({ dot = false, mono = false }: { dot?: boolean; mono?: boolean }) {
  return (
    <Brand href="/" aria-label="SEMO 홈">
      <Image
        src={mono ? '/assets/SEMO-mono.webp' : '/assets/SEMO-header.png'}
        priority
        alt={dot ? 'SEMO.' : 'SEMO'}
        width={mono ? 96 : 89}
        height={28}
        style={{ display: 'block', objectFit: 'contain' }}
      />
    </Brand>
  );
}
const HeaderBox = styled.header<{ compact: boolean }>(({ compact }) => ({
  // compact 헤더(온보딩·로그인 등)는 스크롤해도 화면 상단에 붙어 있다.
  position: compact ? 'sticky' : 'relative',
  top: compact ? 0 : undefined,
  zIndex: compact ? 20 : undefined,
  // Figma 195:2976 — 일반 헤더는 검색창 뒤에 파란 하이라이트를 깐다(헤더 영역 안에서만 보인다).
  background: compact
    ? c.white
    : `${c.white} url(/assets/header-glow.svg) 50% -451px / 1370px 1030px no-repeat`,
  borderBottom: `0.5px solid ${c.gray100}`,
  padding: compact
    ? '12px max(24px, calc((100% - 1200px) / 2))'
    : '8px max(24px, calc((100% - 1200px) / 2))',
  [mobile]: { display: 'none' },
}));
const Search = styled.form({
  display: 'flex',
  alignItems: 'center',
  background: c.white,
  border: `1px solid ${c.gray200}`,
  borderRadius: 8,
  gap: 8,
  padding: '0 16px',
  width: 'min(591px, 55vw)',
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  '& input': { border: 0, padding: 0, height: 42 },
  '& input:focus': { outline: 'none', boxShadow: 'none' },
  '&:focus-within': {
    borderColor: c.primary,
    boxShadow: `0 0 0 3px ${c.overlaySemo}, ${s.focus}`,
  },
  [mobile]: {
    background: '#f7f8fa',
    width: '100%',
    border: 0,
    borderRadius: 14,
    '& input': { background: 'transparent' },
    '&:focus-within': { boxShadow: `0 0 0 2px ${c.primary}` },
  },
});
function SearchBar() {
  const query = useUserStore((s) => s.query),
    setQuery = useUserStore((s) => s.setQuery);
  const router = useRouter();
  return (
    <Search
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push('/explore');
      }}
    >
      <Icon src="/assets/icons/search.webp" size={16} alt="검색" />
      <Input
        aria-label="챌린지, 팀, 분야 검색"
        placeholder="세상의 모든 챌린지, 세모챌"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </Search>
  );
}
// 상단 메뉴 hover는 검색창 포커스와 같은 파란 테두리 + 은은한 파란 번짐(배경은 채우지 않는다).
const navHoverGlow = `inset 0 0 0 1px ${c.primary}, 0 0 0 3px ${c.overlaySemo}, ${s.focus}`;
const Nav = styled.nav({
  display: 'flex',
  gap: 8,
  paddingTop: 4,
  '& a': {
    padding: '8px 10px',
    ...textStyle.body,
    fontSize: mobileFontSize(16),
    fontWeight: 600,
    color: c.gray700,
    borderRadius: 6,
    transition: 'box-shadow 0.15s ease, color 0.15s ease',
  },
  '& a:hover, & a:focus-visible': { color: c.primary, boxShadow: navHoverGlow, outline: 'none' },
  '& a[aria-current=page]': { color: c.primary, background: c.gray50 },
});
// /biz/*는 proxy가 biz 서브도메인으로 리다이렉트하는 교차 출처 경로다. next/link를 쓰면 prefetch·RSC
// 요청이 리다이렉트를 따라가다 CSP connect-src에 막히므로 일반 <a>로 문서 이동시킨다.
const HeaderActionLink = styled.a({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 36,
  padding: '0 12px',
  borderRadius: 6,
  color: c.gray900,
  ...textStyle.bodySmall,
  fontWeight: 600,
  whiteSpace: 'nowrap',
  transition: 'background 0.15s ease',
  '&:hover': { background: c.gray50 },
});
const HeaderProfileAvatar = styled.img({
  width: 28,
  height: 28,
  borderRadius: '50%',
  objectFit: 'cover',
});
const MyProfileAvatar = styled.img({
  width: 40,
  height: 40,
  borderRadius: '50%',
  objectFit: 'cover',
});
const MyProfilePlaceholder = styled.div({
  width: 40,
  height: 40,
  borderRadius: '50%',
  background: c.gray100,
  display: 'grid',
  placeItems: 'center',
  overflow: 'hidden',
  flexShrink: 0,
});
const LogoutButton = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 32,
  height: 32,
  padding: 0,
  border: 0,
  borderRadius: 6,
  background: 'transparent',
  color: c.gray700,
  cursor: 'pointer',
  transition: 'background 0.15s ease, color 0.15s ease',
  '&:hover:not(:disabled)': { background: c.gray100, color: c.gray900 },
  '&:disabled': { cursor: 'default', opacity: 0.6 },
});
// 로그아웃 아이콘(문 밖으로 나가는 화살표). 색은 버튼 color를 따른다.
function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true">
      <path d="M5.31,20.5q-0.76,0-1.28-0.52T3.5,18.69V5.31q0-0.76 0.52-1.28T5.31,3.5h5.95q0.32,0 0.53,0.22t0.22,0.53T11.79,4.78T11.26,5H5.31Q5.19,5 5.1,5.1T5,5.31V18.69q0,0.12 0.1,0.21T5.31,19h5.95q0.32,0 0.53,0.22t0.22,0.53t-0.22,0.53T11.26,20.5H5.31Zm12.31-7.75H9.85q-0.32,0-0.53-0.22T9.1,12t0.22-0.53t0.53-0.22h7.77L15.69,9.33q-0.21-0.21-0.21-0.51t0.21-0.53t0.53-0.24t0.54,0.22l3.09,3.09q0.27,0.27 0.27,0.63t-0.27,0.63l-3.09,3.09q-0.22,0.22-0.53,0.22t-0.54-0.24q-0.22-0.23-0.21-0.53t0.22-0.52l1.91-1.91Z" />
    </svg>
  );
}
// 로그인 시에만 마운트되므로 비로그인 UserShell은 QueryClient 없이도 렌더링할 수 있다.
function HeaderLogoutButton() {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutSession = useLogout();
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutSession(() => router.replace('/'));
    } catch {
      // 세션 정리 예외가 새어나가도 버튼 상태는 finally에서 복구한다.
    } finally {
      setLoggingOut(false);
    }
  };
  return (
    <LogoutButton
      type="button"
      aria-label={loggingOut ? '로그아웃 중…' : '로그아웃'}
      title="로그아웃"
      disabled={loggingOut}
      onClick={() => void handleLogout()}
    >
      <LogoutIcon />
    </LogoutButton>
  );
}
const MobileHeader = styled.header({
  display: 'none',
  [mobile]: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    // 스크롤할 때도 헤더가 화면 상단에 붙어 있게 한다. 배경이 없으면 지나가는
    // 콘텐츠가 비치므로 불투명 흰색을 깐다. zIndex는 하단 탭 네비(Bottom)와 같은 20.
    position: 'sticky',
    top: 0,
    zIndex: 20,
    background: c.white,
    padding: '16px',
    borderBottom: `0.5px solid ${c.gray100}`,
  },
});
const MobileTitleBar = styled.div({
  display: 'grid',
  gridTemplateColumns: '44px minmax(0, 1fr) 44px',
  alignItems: 'center',
  width: '100%',
  minWidth: 0,
  minHeight: 44,
});
const MobileBackLink = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 44,
  height: 44,
  marginLeft: -10,
  borderRadius: 6,
  fontSize: mobileFontSize(28),
  lineHeight: 1,
  color: c.gray900,
  transition: 'background 0.15s ease, transform 0.1s ease',
  '&:active': { transform: 'scale(0.88)' },
});
// 모바일 상단 바의 화면 이름. 문서 제목(h1)은 각 페이지 본문이 갖고, 여기서 h1을 쓰면
// 상세 페이지에 "챌린지 상세"와 공모전 제목 h1이 겹치므로 일반 텍스트로 둔다.
const MobileTitle = styled.p({
  minWidth: 0,
  margin: 0,
  overflow: 'hidden',
  textAlign: 'center',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  ...textStyle.h1_2,
  fontSize: mobileFontSize(18),
});
const Bottom = styled.nav({
  display: 'none',
  [mobile]: {
    position: 'fixed',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    background: c.white,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 'calc(78px + env(safe-area-inset-bottom))',
    padding: '10px 20px calc(20px + env(safe-area-inset-bottom))',
    boxSizing: 'border-box',
    '& a': {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 58,
      height: 58,
      padding: 12,
      borderRadius: 6,
      boxSizing: 'border-box',
      transition: 'background 0.15s ease, transform 0.1s ease',
    },
    '& a:active': { transform: 'scale(0.88)' },
    '& a[aria-current=page]': {
      background: c.gray100,
      '& img': {
        filter:
          'invert(33%) sepia(96%) saturate(4178%) hue-rotate(207deg) brightness(100%) contrast(106%)',
      },
    },
  },
});
const FooterBox = styled.footer({
  background: c.gray50,
  padding: '50px 60px',
  display: 'flex',
  flexDirection: 'column',
  gap: 23,
  ...textStyle.body,
  lineHeight: 'normal',
  [mobile]: {
    padding: '32px 16px',
    gap: 24,
    ...textStyle.caption,
    borderTop: `0.5px solid ${c.gray100}`,
  },
});
// 모바일에서는 좌우 배치를 풀어 로고 → 정책 링크 → 회사 정보 → SNS 순으로 쌓는다.
const FooterRow = styled(Row)({
  justifyContent: 'space-between',
  [mobile]: { flexDirection: 'column', alignItems: 'flex-start', gap: 24 },
});
const FooterBottomRow = styled(FooterRow)({
  alignItems: 'flex-end',
  [mobile]: { alignItems: 'flex-start' },
});
const FooterLinks = styled(Row)({
  color: c.gray900,
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  [mobile]: {
    justifyContent: 'flex-start',
    gap: '4px 16px',
    '& a': { padding: '6px 0' },
  },
});
const FooterCompany = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  width: 329,
  color: c.gray900,
  [mobile]: { width: '100%', color: c.gray700 },
});
const FooterSocial = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 8,
  [mobile]: { alignItems: 'flex-start', gap: 12 },
});
const SocialCircle = styled.span({
  width: 24,
  height: 24,
  borderRadius: 18,
  background: c.gray500,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});
// 본문 챌린지 목록과 같은 1200 컨테이너 폭에 맞춰 가운데 정렬한다.
const MiceplansAd = styled.a({
  display: 'block',
  width: '100%',
  maxWidth: 1200,
  margin: '0 auto',
  borderRadius: 12,
  overflow: 'hidden',
  transition: 'opacity 0.15s ease',
  '&:hover': { opacity: 0.9 },
  img: { display: 'block', width: '100%', height: 'auto' },
});
export function Footer() {
  return (
    <FooterBox>
      <MiceplansAd
        href="https://www.miceplans.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="마이스플랜즈 홈페이지 새 탭에서 열기"
      >
        <Image
          src="/assets/ads/miceplans-footer.webp"
          alt="MICE PLANS 행사, 해커톤 대행 문의"
          width={2400}
          height={223}
          sizes="(max-width: 1200px) 100vw, 1200px"
        />
      </MiceplansAd>
      <FooterRow>
        <Logo dot mono />
        <FooterLinks>
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/youth">청소년 보호 정책</Link>
          <Link href="/refund-policy">환불 정책</Link>
          <Link href="/privacy-consent">개인정보 수집·이용 동의</Link>
          <Link href="/marketing-consent">마케팅 정보 수신 동의</Link>
          <Link href="/application-consent">개인정보 제3자 제공 동의</Link>
        </FooterLinks>
      </FooterRow>
      <FooterBottomRow>
        <FooterCompany>
          <span>(주)마이스플랜즈 | 대표 유철한</span>
          <span>사업자등록번호 617-81-98126</span>
          <span>부산광역시 해운대구 센텀북대로 60, 18층 1807호</span>
          <span>051-783-1170 / mice@miceplans.com</span>
          <span>호스팅 제공자 Amazon Web Services</span>
        </FooterCompany>
        <FooterSocial>
          <Row style={{ gap: 4 }}>
            <a
              href="https://www.miceplans.com/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="MICEPLANS"
            >
              <SocialCircle>
                <Image
                  src="/assets/icons/figma-footer/miceplans.svg"
                  alt=""
                  width={13.41}
                  height={12}
                />
              </SocialCircle>
            </a>
            <a
              href="https://www.youtube.com/@icclabcreativecontentslab6004/videos"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube"
            >
              <SocialCircle>
                <Image
                  src="/assets/icons/figma-footer/youtube.svg"
                  alt=""
                  width={14.19}
                  height={10}
                />
              </SocialCircle>
            </a>
            <a
              href="https://www.instagram.com/miceplans/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              style={{ display: 'flex' }}
            >
              <Image src="/assets/icons/figma-footer/instagram.svg" alt="" width={24} height={24} />
            </a>
          </Row>
          <span style={{ color: c.gray500 }}>© MICEPLANS. ALL Rights Reserved.</span>
        </FooterSocial>
      </FooterBottomRow>
    </FooterBox>
  );
}
export function UserShell({
  children,
  title,
  compact = false,
  footer = true,
  navigation = true,
  hideMobileHeader = false,
  hideHeader = false,
  hideMobileTitle = false,
  back = '/my',
  backToPrevious = false,
  headerLine = true,
}: {
  children: ReactNode;
  title?: string;
  compact?: boolean;
  footer?: boolean;
  navigation?: boolean;
  hideMobileHeader?: boolean;
  /** true면 데스크톱 헤더도 그리지 않는다(온보딩처럼 화면 전체를 쓰는 흐름). */
  hideHeader?: boolean;
  hideMobileTitle?: boolean;
  back?: string;
  /** true면 앱 안에서 들어온 경우 뒤로가기가 직전 화면으로 돌아가고, 직접 진입이면 `back`으로 이동한다. */
  backToPrevious?: boolean;
  /** false면 헤더 아래 구분선을 그리지 않는다(카테고리 탭이 바로 이어지는 화면). */
  headerLine?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [menuTab, setMenuTab] = useState<MegaMenuTab | null>(null);
  useEffect(() => {
    void useUserStore.persist.rehydrate();
  }, []);
  const { user: authUser } = useAuth();
  const isLoggedIn = authUser !== undefined;
  const profileImageUrl = authUser?.profileImageUrl ?? null;
  useNotificationStream(isLoggedIn);
  const navItems = [
    ['/', '홈', '/assets/icons/figma-footer/home.svg'],
    ['/explore', '챌린지 탐색', '/assets/icons/figma-footer/search.svg'],
    ['/teams', '팀 탐색', '/assets/icons/figma-footer/team.svg'],
    ['/notifications', '알림', '/assets/icons/figma-footer/alert.svg'],
    ['/my', 'MY', '/assets/icons/figma-footer/account.svg'],
  ];
  return (
    <>
      <Global
        styles={{
          '@font-face': {
            fontFamily: 'Pretendard',
            src: 'url(/fonts/PretendardVariable.woff2) format("woff2")',
            fontWeight: '100 900',
            fontStyle: 'normal',
            fontDisplay: 'swap',
          },
          body: { ...textStyle.body, color: c.gray900, background: c.white },
          'button,input,select,textarea': {
            fontFamily: 'Pretendard',
            fontSize: 'inherit',
            color: 'inherit',
          },
          button: { cursor: 'pointer' },
          'button:disabled': { cursor: 'not-allowed' },
          ':focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 3 },
          'input,select,textarea': { accentColor: c.primary },
          img: { display: 'block' },
        }}
      />
      {!hideHeader && (
        <HeaderBox
          compact={compact}
          style={headerLine ? undefined : { borderBottom: 0 }}
          onMouseLeave={() => setMenuTab(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMenuTab(null);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setMenuTab(null);
          }}
        >
          <Row
            style={{
              // 로고는 항상 레이아웃(최대 1200px) 왼쪽 끝에 맞춘다.
              justifyContent: 'space-between',
              minHeight: compact ? 31 : 56,
            }}
          >
            <Logo />
            {!compact && (
              <>
                <SearchBar />
                <Row gap={20}>
                  <HeaderActionLink href="/biz/postings/new">챌린지 만들기</HeaderActionLink>
                  <HeaderActionLink href="/biz/operations">챌린지 대행 문의</HeaderActionLink>
                  {isLoggedIn ? (
                    <>
                      <Link href="/notifications" aria-label="알림">
                        <Icon src="/assets/icons/bell.webp" alt="알림" />
                      </Link>
                      <HeaderLogoutButton />
                      {/* 프로필은 헤더 맨 오른쪽 */}
                      <Link href="/my" aria-label="내 프로필">
                        {profileImageUrl ? (
                          <HeaderProfileAvatar src={profileImageUrl} alt="" />
                        ) : (
                          <Icon src="/assets/icons/profile.webp" alt="프로필" />
                        )}
                      </Link>
                    </>
                  ) : (
                    <Link href="/login">
                      <Button as="span" small>
                        로그인/회원가입
                      </Button>
                    </Link>
                  )}
                </Row>
              </>
            )}
          </Row>
          {!compact && (
            <Nav>
              <Link
                href="/explore"
                aria-current={path.startsWith('/explore') ? 'page' : undefined}
                onMouseEnter={() => setMenuTab('explore')}
                onFocus={() => setMenuTab('explore')}
                onClick={() => setMenuTab(null)}
              >
                챌린지 탐색
              </Link>
              <Link
                href="/teams"
                aria-current={path.startsWith('/teams') ? 'page' : undefined}
                onMouseEnter={() => setMenuTab('teams')}
                onFocus={() => setMenuTab('teams')}
                onClick={() => setMenuTab(null)}
              >
                팀 탐색
              </Link>
              <Link
                href="/people"
                aria-current={path.startsWith('/people') ? 'page' : undefined}
                onMouseEnter={() => setMenuTab('people')}
                onFocus={() => setMenuTab('people')}
                onClick={() => setMenuTab(null)}
              >
                팀원 찾기
              </Link>
              <Link
                href={themeHref('extracurricular')}
                aria-current={path.startsWith(themeHref('extracurricular')) ? 'page' : undefined}
                onMouseEnter={() => setMenuTab(null)}
                onFocus={() => setMenuTab(null)}
              >
                대외활동/강연
              </Link>
            </Nav>
          )}
          {!compact && menuTab && (
            <MegaMenu tab={menuTab} onTabChange={setMenuTab} onNavigate={() => setMenuTab(null)} />
          )}
        </HeaderBox>
      )}
      {!hideMobileHeader && (
        <MobileHeader style={headerLine ? undefined : { borderBottom: 0 }}>
          {title || hideMobileTitle ? (
            <MobileTitleBar>
              <MobileBackLink
                href={back}
                aria-label="뒤로가기"
                onClick={(e) => {
                  if (!backToPrevious || !hasInAppHistory()) return;
                  e.preventDefault();
                  router.back();
                }}
              >
                ‹
              </MobileBackLink>
              <MobileTitle aria-hidden={hideMobileTitle}>
                {hideMobileTitle ? null : title}
              </MobileTitle>
            </MobileTitleBar>
          ) : (
            <>
              <Logo dot />
              {!compact && <SearchBar />}
            </>
          )}
        </MobileHeader>
      )}
      <main style={{ minWidth: 0, flex: 1 }}>
        <div>{children}</div>
      </main>
      {footer && <Footer />}
      {navigation && (
        <>
          <MobileOnly style={{ height: 'calc(78px + env(safe-area-inset-bottom))' }} />
          <Bottom aria-label="하단 메뉴">
            {navItems.map(([href, label, icon]) => (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={
                  (href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined
                }
              >
                <Icon src={icon} size={34} alt={label} />
              </Link>
            ))}
          </Bottom>
        </>
      )}
    </>
  );
}
export type ContentSize = 'default' | 'medium' | 'narrow';
const contentWidths: Record<ContentSize, string> = {
  default: 'min(1200px, calc(100% - 48px))',
  medium: 'min(720px, calc(100% - 48px))',
  narrow: 'min(640px, calc(100% - 48px))',
};
const contentBase = { margin: '0 auto', padding: '40px 0' };
const contentMobile = { [mobile]: { width: '100%', padding: '24px 16px' } };
export const Content = styled.div<{ size?: ContentSize }>(
  ({ size = 'default' }) => ({ width: contentWidths[size] }),
  contentBase,
  contentMobile,
);
export const FormContent = styled.form<{ size?: ContentSize }>(
  ({ size = 'default' }) => ({ width: contentWidths[size] }),
  contentBase,
  { display: 'flex', flexDirection: 'column', gap: 32 },
  contentMobile,
);
export const myMenu = [
  ['/my/teams', '내 팀'],
  ['/my/bookmarks', '북마크 챌린지'],
  ['/my/recent', '최근 본 공모전'],
  ['/my/applications', '지원현황'],
  ['/my/interests', '관심분야 설정'],
  ['/my/notifications', '알림 설정'],
  ['/my/account', '계정 설정'],
];
const MyGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: '240px minmax(0, 1fr)',
  maxWidth: 1200,
  margin: 'auto',
  minHeight: 562,
  [mobile]: { display: 'block', minHeight: 0 },
});
const MyAside = styled.aside({
  borderRight: `0.5px solid ${c.gray100}`,
  padding: '40px 0',
  '& a': {
    display: 'block',
    padding: '13px 16px',
    ...textStyle.bodySmall,
    color: c.gray700,
    borderRadius: 8,
    transition: 'background 0.15s ease, color 0.15s ease',
  },
  '& a:hover': { background: c.gray50, color: c.gray900 },
  '& a[aria-current=page]': { background: c.gray100 },
  [mobile]: { display: 'none' },
});
export function MyShell({
  children,
  title,
  hideMobileTitle = false,
}: {
  children: ReactNode;
  title: string;
  hideMobileTitle?: boolean;
}) {
  const path = usePathname();
  const { user: authUser } = useAuth();
  const userName = authUser ? (authUser.name ?? '사용자') : '';
  const profileImageUrl = authUser?.profileImageUrl ?? null;
  return (
    <UserShell compact title={title} hideMobileTitle={hideMobileTitle}>
      <MyGrid>
        <MyAside>
          <Link href="/my">
            <Row>
              {profileImageUrl ? (
                <MyProfileAvatar src={profileImageUrl} alt="" />
              ) : (
                <MyProfilePlaceholder data-testid="my-profile-placeholder">
                  <DefaultAvatarIcon size={32} />
                </MyProfilePlaceholder>
              )}
              {userName}
            </Row>
          </Link>
          {myMenu.map(([href, label]) => (
            <Link href={href} key={href} aria-current={path.startsWith(href) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </MyAside>
        <div style={{ minWidth: 0 }}>
          <MyContent>{children}</MyContent>
        </div>
      </MyGrid>
    </UserShell>
  );
}
const MyContent = styled.div({ padding: '32px', [mobile]: { padding: '20px 16px' } });
