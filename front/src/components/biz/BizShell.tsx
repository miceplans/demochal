'use client';
import { AD_SALES_ENABLED } from '@/features/biz/adSales';
import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Global } from '@emotion/react';
import styled from '@emotion/styled';
import { colors as c, shadows as s, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { usePathname, useRouter } from 'next/navigation';
import { generated } from '@semochal/api-client';
import { Badge as BaseBadge } from '@/components/ui/Badge';
import {
  FLOAT_MAX_WIDTH,
  FLOAT_SCROLL_RANGE,
  isMenuActive,
  lerp,
  lerpRgba,
  routeOf,
} from './BizShell.logic';
import { useAuth } from '@/features/auth/AuthProvider';
import { useLogout } from '@/features/auth/session';
import { DEFAULT_SITE_ORIGIN, SITE_ORIGIN } from '@/lib/biz';

export { isMenuActive, routeOf } from './BizShell.logic';

const BizNavContext = createContext('');
// bz 호스트(광고형 상품·네이버페이) 여부 — 레이아웃이 요청 호스트로 판별해 내려준다.
const BizBzHostContext = createContext(false);
export function BizNavProvider({
  base,
  isBz = false,
  children,
}: {
  base: string;
  isBz?: boolean;
  children: ReactNode;
}) {
  return (
    <BizNavContext.Provider value={base}>
      <BizBzHostContext.Provider value={isBz}>{children}</BizBzHostContext.Provider>
    </BizNavContext.Provider>
  );
}
export const useBizBase = () => useContext(BizNavContext);
export const useIsBzHost = () => useContext(BizBzHostContext);
export function useBizHref() {
  const base = useBizBase();
  return (path: string) => `${base}${path === '/' ? '' : path}`;
}
export function BizLink({
  href,
  ...rest
}: { href: string; children: ReactNode } & Omit<Parameters<typeof Link>[0], 'href'>) {
  const hrefOf = useBizHref();
  return <Link href={hrefOf(href)} {...rest} />;
}

export const BizGlobalStyles = (
  <Global
    styles={{
      body: { ...textStyle.body, color: c.gray900, background: c.white },
      'button,input,select,textarea': {
        fontFamily: 'Pretendard',
        fontSize: 'inherit',
        color: 'inherit',
      },
      button: { cursor: 'pointer' },
      ':focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 3 },
      img: { display: 'block' },
    }}
  />
);

export const BizBrand = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  whiteSpace: 'nowrap',
});
export function Logo({
  size = 24,
  mono = false,
  href,
  label = 'SEMO.BIZ 홈',
}: {
  size?: number;
  mono?: boolean;
  href?: string;
  label?: string;
}) {
  const hrefOf = useBizHref();
  return (
    <BizBrand href={href ?? hrefOf('/dashboard')} aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mono ? '/assets/SEMOBIZ-mono.png' : '/assets/SEMOBIZ.png'}
        alt="SEMO.BIZ"
        style={{ height: size, width: 'auto', display: 'block' }}
      />
    </BizBrand>
  );
}

const LandingHeaderBar = styled.header<{ progress: number; width: string }>(
  ({ progress: p, width }) => ({
    position: 'fixed',
    left: '50%',
    transform: 'translateX(-50%)',
    top: lerp(0, 16, p),
    width,
    height: 64,
    zIndex: 50,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: `0 ${lerp(80, 32, p)}px`,
    background: `rgba(255, 255, 255, ${lerp(1, 0.72, p).toFixed(3)})`,
    backdropFilter: `blur(${lerp(0, 16, p)}px)`,
    WebkitBackdropFilter: `blur(${lerp(0, 16, p)}px)`,
    borderRadius: lerp(0, 16, p),
    border: `0.5px solid ${lerpRgba([244, 244, 244, 1], [223, 226, 231, 0.6], p)}`,
    boxShadow: `0 ${lerp(0, 16, p)}px ${lerp(0, 40, p)}px rgba(16, 20, 30, ${lerp(0, 0.1, p).toFixed(3)})`,
    willChange: 'top, width, padding, border-radius, background, box-shadow',
    [mobile]: {
      top: lerp(0, 8, p),
      padding: `0 ${lerp(20, 16, p)}px`,
    },
  }),
);
const HeaderCtas = styled.div({ display: 'flex', gap: 8 });
const HeaderJoin = styled(BizLink)({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 130,
  height: 37,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
  fontSize: mobileFontSize(13),
  [mobile]: { width: 'auto', padding: '0 12px' },
});
const HeaderSignup = styled(BizLink)({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 130,
  height: 37,
  borderRadius: 6,
  background: c.white,
  border: `0.5px solid ${c.gray200}`,
  color: c.gray900,
  ...textStyle.overline,
  fontSize: mobileFontSize(12),
  [mobile]: { width: 'auto', padding: '0 12px' },
});

export function BizLandingHeader() {
  const [progress, setProgress] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      setProgress(Math.min(1, Math.max(0, window.scrollY / FLOAT_SCROLL_RANGE)));
      ticking = false;
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    const onResize = () => setViewportWidth(window.innerWidth);
    update();
    onResize();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const margin = viewportWidth <= 480 ? 16 : 32;
  const floatingWidth = viewportWidth ? Math.min(viewportWidth - margin, FLOAT_MAX_WIDTH) : 0;
  const width = viewportWidth ? `${lerp(viewportWidth, floatingWidth, progress)}px` : '100%';

  return (
    <LandingHeaderBar progress={progress} width={width}>
      <Logo size={26} />
      <HeaderCtas>
        <HeaderJoin href="/#inquiry">챌린지 문의하기</HeaderJoin>
        <HeaderSignup href="/login">가입하기</HeaderSignup>
      </HeaderCtas>
    </LandingHeaderBar>
  );
}

const SidebarBox = styled.aside({
  position: 'fixed',
  top: 0,
  left: 0,
  bottom: 0,
  width: 220,
  borderRight: `0.5px solid ${c.gray100}`,
  padding: '28px 18px',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  overflowY: 'auto',
  zIndex: 10,
});
const SidebarTop = styled.div({ display: 'flex', flexDirection: 'column', gap: 24 });
const NavItems = styled.nav({ display: 'flex', flexDirection: 'column', width: 183 });
const NavItem = styled(Link, { shouldForwardProp: (prop) => prop !== 'active' })<{
  active?: boolean;
}>(({ active }) => ({
  display: 'block',
  padding: '10px 12px',
  borderRadius: 6,
  textAlign: 'left',
  ...textStyle.subtitle,
  color: c.gray900,
  background: active
    ? 'linear-gradient(90deg, rgba(11, 110, 255, 0.1) 0%, rgba(255, 255, 255, 0.1) 100%)'
    : 'transparent',
}));

const ProfileRow = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
});
const AdminIdentity = styled(Link)({ display: 'flex', alignItems: 'center', gap: 10 });
const Avatar = styled.span({
  width: 34,
  height: 34,
  borderRadius: '50%',
  background: c.paleBlue,
  color: c.primary,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  overflow: 'hidden',
  ...textStyle.caption2,
  '& img': { width: '100%', height: '100%', objectFit: 'cover' },
});
const LogoutIcon = styled.button({
  display: 'inline-flex',
  color: c.gray500,
  background: 'none',
  border: 0,
  padding: 0,
});

// bz 호스트는 광고형 상품을 판매하므로 디자인 상품 대신 광고 관리를 노출한다(빌드 플래그와 무관).
export function bizMenu(isBz: boolean): [string, string][] {
  return [
    ['/dashboard', '대시보드'],
    ['/postings', '공고 관리'],
    ['/applications', '신청자 응답'],
    ...(isBz || AD_SALES_ENABLED ? ([['/ads', '광고 관리']] as [string, string][]) : []),
    ...(isBz ? [] : ([['/design-products', '디자인 상품']] as [string, string][])),
    ['/billing', '결제 내역 관리'],
    ['/operations', '챌린지 대행 문의'],
  ];
}

export function BizSidebar() {
  const route = routeOf(usePathname());
  const base = useBizBase();
  const menu = bizMenu(useIsBzHost());
  const router = useRouter();
  const { user: authUser, status: authStatus } = useAuth();
  const authPending = authStatus === 'loading';
  const { data: business, isPending: businessPending } = generated.useFindMyBusiness({
    query: { retry: false },
  });
  // 사이드바 아바타는 기업 로고 → 내 프로필 이미지 → 이름 첫 글자 순으로 표시한다.
  const logoFileId = business?.status === 200 ? business.data.logoImageFileId : undefined;
  const { data: logoFile } = generated.useGetFile(logoFileId ?? '', {
    query: { enabled: !!logoFileId },
  });
  const logoUrl = logoFileId && logoFile?.status === 200 ? (logoFile.data.url ?? null) : null;
  const profileImageUrl = authUser?.profileImageUrl ?? null;
  const avatarImage = logoUrl ?? profileImageUrl;
  const accountName = authUser ? (authUser.name ?? '') : authPending ? '불러오는 중' : '';
  const businessName =
    business?.status === 200 ? (business.data.name ?? '') : businessPending ? '불러오는 중' : '';
  const logoutSession = useLogout();
  const activeHref = menu.reduce(
    (best, [href]) => (isMenuActive(route, href) && href.length > best.length ? href : best),
    '',
  );
  const logout = () => {
    void logoutSession(() => router.push(`${base}/login`));
  };
  return (
    <SidebarBox>
      <SidebarTop>
        {/* 사이드바 로고는 기업 콘솔 대시보드가 아닌 세모챌 메인 사이트로 보낸다. */}
        <Logo size={28} href={SITE_ORIGIN || DEFAULT_SITE_ORIGIN} label="세모챌 홈" />
        <NavItems aria-label="기업 콘솔 메뉴">
          {menu.map(([href, label]) => (
            <NavItem
              key={href}
              href={`${base}${href}`}
              active={href === activeHref ? true : undefined}
              aria-current={href === activeHref ? 'page' : undefined}
            >
              {label}
            </NavItem>
          ))}
        </NavItems>
      </SidebarTop>
      <ProfileRow>
        <AdminIdentity href={`${base}/profile`} aria-label="내 프로필">
          <Avatar aria-hidden>
            {avatarImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarImage} alt="" />
            ) : accountName ? (
              accountName[0]
            ) : null}
          </Avatar>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ ...textStyle.caption2, color: c.gray900 }}>{accountName}</strong>
            <span style={{ fontSize: mobileFontSize(11), fontWeight: 500, color: c.gray500 }}>
              {businessName}
            </span>
          </span>
        </AdminIdentity>
        <LogoutIcon type="button" onClick={logout} aria-label="로그아웃">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M5 21C4.45 21 3.97917 20.8042 3.5875 20.4125C3.19583 20.0208 3 19.55 3 19V5C3 4.45 3.19583 3.97917 3.5875 3.5875C3.97917 3.19583 4.45 3 5 3H11C11.2833 3 11.5208 3.09583 11.7125 3.2875C11.9042 3.47917 12 3.71667 12 4C12 4.28333 11.9042 4.52083 11.7125 4.7125C11.5208 4.90417 11.2833 5 11 5H5V19H11C11.2833 19 11.5208 19.0958 11.7125 19.2875C11.9042 19.4792 12 19.7167 12 20C12 20.2833 11.9042 20.5208 11.7125 20.7125C11.5208 20.9042 11.2833 21 11 21H5ZM17.175 13H10C9.71667 13 9.47917 12.9042 9.2875 12.7125C9.09583 12.5208 9 12.2833 9 12C9 11.7167 9.09583 11.4792 9.2875 11.2875C9.47917 11.0958 9.71667 11 10 11H17.175L15.3 9.125C15.1167 8.94167 15.025 8.71667 15.025 8.45C15.025 8.18333 15.1167 7.95 15.3 7.75C15.4833 7.55 15.7167 7.44583 16 7.4375C16.2833 7.42917 16.525 7.525 16.725 7.725L20.3 11.3C20.5 11.5 20.6 11.7333 20.6 12C20.6 12.2667 20.5 12.5 20.3 12.7L16.725 16.275C16.525 16.475 16.2875 16.5708 16.0125 16.5625C15.7375 16.5542 15.5 16.45 15.3 16.25C15.1167 16.05 15.0292 15.8125 15.0375 15.5375C15.0458 15.2625 15.1417 15.0333 15.325 14.85L17.175 13Z"
              fill="currentColor"
            />
          </svg>
        </LogoutIcon>
      </ProfileRow>
    </SidebarBox>
  );
}

const FooterBox = styled.footer({
  background: `linear-gradient(180deg, ${c.white} 0%, #e7f2ff 100%)`,
  padding: '32px 60px',
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
  ...textStyle.body,
  lineHeight: 'normal',
});
export function BizFooter({ logoSize = 31 }: { logoSize?: number }) {
  const hrefOf = useBizHref();
  // 광고 상품(광고 운영정책·상품 설명)은 bz 호스트에만 있다. biz 호스트는 요금 안내를 보여 준다.
  const isBz = useIsBzHost();
  return (
    <FooterBox>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <Logo size={logoSize} mono />
        <nav
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 12,
            color: c.gray900,
          }}
        >
          <Link href={hrefOf('/privacy')}>개인정보처리방침</Link>
          <Link href={hrefOf('/terms')}>이용약관</Link>
          {isBz ? (
            <>
              <Link href={hrefOf('/advertising')}>광고 운영정책</Link>
              <Link href={hrefOf('/advertising/products')}>상품 설명</Link>
            </>
          ) : (
            <Link href={hrefOf('/pricing')}>요금 안내</Link>
          )}
          <Link href={hrefOf('/refund-policy')}>환불 정책</Link>
          <Link href={hrefOf('/business-info-consent')}>기관회원 정보 수집·이용 동의</Link>
        </nav>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 329, color: c.gray900 }}
        >
          <span>(주)마이스플랜즈 | 대표 유철한</span>
          <span>사업자등록번호 617-81-98126</span>
          <span>부산광역시 해운대구 센텀북대로 60, 18층 1807호</span>
          <span>051-783-1170 / mice@miceplans.com</span>
          <span>호스팅 제공자 Amazon Web Services</span>
        </div>
        <span style={{ color: c.gray500 }}>© MICEPLANS. ALL Rights Reserved.</span>
      </div>
    </FooterBox>
  );
}

export function BizShell({ children, footer = true }: { children: ReactNode; footer?: boolean }) {
  return (
    <>
      {BizGlobalStyles}
      <BizSidebar />
      <div
        style={{
          marginLeft: 220,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <main
          style={{
            minWidth: 0,
            minHeight: '100dvh',
            padding: '80px 60px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          {children}
        </main>
        {footer && <BizFooter />}
      </div>
    </>
  );
}

export const BizContent = styled.div({
  width: '100%',
  maxWidth: 1100,
  margin: '0 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 48,
});
export const PageTitle = styled.h1(textStyle.h1_2);
export const SectionTitle = styled.h2(textStyle.h2_2);
export const SectionHeader = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
});
export const PrimaryButton = styled.button({
  border: 0,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
  padding: '10px 12px',
  '&:hover:not(:disabled)': { background: c.primaryHover },
  '&:disabled': { opacity: 0.5, cursor: 'not-allowed' },
});
export const OutlineButton = styled.button({
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 6,
  background: c.white,
  color: c.gray900,
  ...textStyle.overline,
  padding: '10px 12px',
  '&:hover': { background: c.gray50 },
});
export const Field = styled.label({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  ...textStyle.h2_2,
});
export const FieldInput = styled.input({
  height: 40,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  background: c.white,
  '&::placeholder': { color: c.gray500 },
  '&:focus': { outline: 'none', boxShadow: s.focus },
});
export const TableBox = styled.div({
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 12,
  overflow: 'hidden',
});
export const THead = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '14px 16px',
  background: c.gray100,
  ...textStyle.h3_2,
});
export const TRow = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '18px 16px',
  background: c.white,
  ...textStyle.h1,
  borderTop: `0.5px solid ${c.gray100}`,
});
export const StatBox = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: 20,
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 12,
  minWidth: 0,
});
export const StatValue = styled.strong({ fontSize: mobileFontSize(28), fontWeight: 700 });
export const Delta = styled.span({ ...textStyle.metaText, color: c.green });
export const StatusTag = styled(BaseBadge)(textStyle.label);
