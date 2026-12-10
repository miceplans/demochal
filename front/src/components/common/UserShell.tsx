'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Global } from '@emotion/react';
import styled from '@emotion/styled';
import { colors as c, shadows as s, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { Icon, Row, MobileOnly, Input, Button } from './Primitives';
import { useUserStore } from '@/stores/useUserStore';
import { useNotificationStream } from '@/lib/useNotificationStream';
import { categories, roles } from '@/data/user-design';
import { useAuth } from '@/features/auth/AuthProvider';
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
        src={mono ? '/assets/SEMO-mono.webp' : '/assets/SEMO.png'}
        priority
        alt={dot ? 'SEMO.' : 'SEMO'}
        width={96}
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
  // 일반 헤더는 하이라이트(::before)가 비치도록 배경을 비운다. 바탕 흰색은 body가 깐다.
  background: compact ? c.white : undefined,
  borderBottom: `0.5px solid ${c.gray100}`,
  // Figma 195:2976 — 검색창 뒤 파란 하이라이트. 헤더 아래로도 번지되 본문 콘텐츠보다 뒤에 깔린다.
  '&::before': compact
    ? undefined
    : {
        content: '""',
        position: 'absolute',
        zIndex: -1,
        top: 0,
        left: 0,
        right: 0,
        height: 580,
        background:
          'url(/assets/header-glow.svg) calc(50% + 54px) -451px / 1370px 1030px no-repeat',
        pointerEvents: 'none',
      },
  padding: compact
    ? '12px max(24px, calc((100% - 1200px) / 2))'
    : '8px max(24px, calc((100% - 1200px) / 2))',
  [mobile]: { display: 'none' },
}));
const Search = styled.form({
  display: 'flex',
  alignItems: 'center',
  background: c.white,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  gap: 8,
  padding: '0 16px',
  width: 'min(591px, 55vw)',
  '& input': { border: 0, padding: 0, height: 42 },
  '& input:focus': { outline: 'none', boxShadow: 'none' },
  '&:focus-within': { boxShadow: s.focus },
  [mobile]: {
    background: '#f7f8fa',
    width: '100%',
    border: 0,
    borderRadius: 14,
    '& input': { background: 'transparent' },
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
const Nav = styled.nav({
  display: 'flex',
  gap: 8,
  paddingTop: 4,
  '& a': {
    padding: '8px 10px',
    ...textStyle.body,
    fontSize: mobileFontSize(16),
    color: c.gray700,
    borderRadius: 6,
    transition: 'background 0.15s ease, color 0.15s ease',
  },
  '& a:hover': { background: c.gray50 },
  '& a[aria-current=page]': { color: c.primary, background: c.gray50 },
});
// 링커리어 스타일: nav 항목에 호버하면 헤더 아래에 전체 너비 가로 바가 펼쳐져 하위 항목을 한 줄로 보여준다.
const SubNavBar = styled.div({
  position: 'absolute',
  // 헤더 하단 선을 덮어 nav와 단차 없이 이어 붙인다.
  top: 'calc(100% - 0.5px)',
  left: 0,
  right: 0,
  zIndex: 30,
  padding: '0 max(24px, calc((100% - 1200px) / 2))',
  background: c.white,
  // 그림자는 아래쪽으로만 보이게 자른다.
  boxShadow: s.toast,
  clipPath: 'inset(0 0 -24px 0)',
  '& ul': {
    display: 'grid',
    gridTemplateRows: 'repeat(4, auto)',
    gridAutoFlow: 'column',
    gridAutoColumns: 'max-content',
    gap: '0 48px',
    margin: 0,
    padding: '4px 0 12px',
    listStyle: 'none',
  },
  '& a': {
    display: 'block',
    padding: '8px 10px',
    ...textStyle.metaText,
    color: c.gray500,
    whiteSpace: 'nowrap',
    borderRadius: 6,
    transition: 'background 0.15s ease, color 0.15s ease',
  },
  '& a:hover': { color: c.gray900, background: c.gray50 },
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
});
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
  [mobile]: { display: 'none' },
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
export function Footer() {
  return (
    <FooterBox>
      <Row style={{ justifyContent: 'space-between' }}>
        <Logo dot mono />
        <Row style={{ color: c.gray900, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/terms">이용약관</Link>
          <Link href="/youth">청소년 보호 정책</Link>
          <Link href="/refund-policy">환불 정책</Link>
          <Link href="/privacy-consent">개인정보 수집·이용 동의</Link>
          <Link href="/marketing-consent">마케팅 정보 수신 동의</Link>
          <Link href="/application-consent">개인정보 제3자 제공 동의</Link>
        </Row>
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 329, color: c.gray900 }}
        >
          <span>(주)마이스플랜즈 | 대표 유철한</span>
          <span>사업자등록번호 617-81-98126</span>
          <span>부산광역시 해운대구 센텀북대로 60 센텀IS타워 1807호</span>
          <span>051-783-1170 / mice@miceplans.com</span>
          <span>호스팅 제공자 Amazon Web Services</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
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
        </div>
      </Row>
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
  const [subNav, setSubNav] = useState<{ key: 'explore' | 'teams'; left: number } | null>(null);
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
          onMouseLeave={() => setSubNav(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setSubNav(null);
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
                onMouseEnter={(e) =>
                  setSubNav({ key: 'explore', left: e.currentTarget.offsetLeft })
                }
                onFocus={(e) => setSubNav({ key: 'explore', left: e.currentTarget.offsetLeft })}
              >
                챌린지 탐색
              </Link>
              <Link
                href="/teams"
                aria-current={path.startsWith('/teams') ? 'page' : undefined}
                onMouseEnter={(e) => setSubNav({ key: 'teams', left: e.currentTarget.offsetLeft })}
                onFocus={(e) => setSubNav({ key: 'teams', left: e.currentTarget.offsetLeft })}
              >
                팀 탐색
              </Link>
              <Link
                href="/people"
                aria-current={path.startsWith('/people') ? 'page' : undefined}
                onMouseEnter={() => setSubNav(null)}
                onFocus={() => setSubNav(null)}
              >
                팀원 찾기
              </Link>
            </Nav>
          )}
          {!compact && subNav && (
            <SubNavBar
              style={{ paddingLeft: subNav.left }}
              aria-label={subNav.key === 'explore' ? '챌린지 종목' : '팀 모집 역할'}
            >
              <ul>
                {(subNav.key === 'explore' ? categories : roles).map((item) => (
                  <li key={item}>
                    <Link
                      onClick={() => setSubNav(null)}
                      href={`/${subNav.key === 'explore' ? 'explore?category' : 'teams?role'}=${encodeURIComponent(item)}`}
                    >
                      {item}
                    </Link>
                  </li>
                ))}
              </ul>
            </SubNavBar>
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
                <MyProfilePlaceholder />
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
