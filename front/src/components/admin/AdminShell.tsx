'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Global } from '@emotion/react';
import styled from '@emotion/styled';
import { Button } from '@/components/common/Primitives';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { adminMenu } from '@/data/admin-design';
import { routeOf } from './AdminShell.logic';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAuthGate, useLoginRedirect } from '@/components/auth/RequireAuth';
import { useLogout } from '@/features/auth/session';

export { routeOf } from './AdminShell.logic';

const roleLabel: Record<string, string> = {
  admin: '관리자',
  business: '기업',
  user: '일반 사용자',
};

const AdminNavContext = createContext('');
export function AdminNavProvider({ base, children }: { base: string; children: ReactNode }) {
  return <AdminNavContext.Provider value={base}>{children}</AdminNavContext.Provider>;
}
export const useAdminBase = () => useContext(AdminNavContext);
export function useAdminHref() {
  const base = useAdminBase();
  return (path: string) => `${base}${path === '/' ? '' : path}`;
}
export const AdminGlobalStyles = (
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

/** 로그아웃 후 로그인 화면으로 보낸다. 실패해도 세션이 남지 않도록 캐시는 항상 비운다. */
function useAdminLogout() {
  const router = useRouter();
  const hrefOf = useAdminHref();
  const logout = useLogout();
  return () => {
    void logout(() => router.push(hrefOf('/login')));
  };
}

function AdminSidebar() {
  const logout = useAdminLogout();
  const route = routeOf(usePathname() ?? '');
  const hrefOf = useAdminHref();
  const { user: me } = useAuth();
  const name = me?.name ?? '';
  const role = me?.role ? (roleLabel[me.role] ?? me.role) : '';
  return (
    <SidebarBox>
      <div>
        <BrandRow aria-label="세모챌 관리자">
          <Image src="/assets/SEMOADMIN.webp" alt="세모챌 관리자" width={88} height={28} priority />
        </BrandRow>
        <NavItems aria-label="관리자 메뉴">
          {adminMenu.map(([href, label]) => {
            const active =
              href === '/' ? route === '/' : route === href || route.startsWith(`${href}/`);
            return (
              <NavItem
                key={label}
                href={hrefOf(href)}
                active={active || undefined}
                aria-current={active ? 'page' : undefined}
              >
                {label}
              </NavItem>
            );
          })}
        </NavItems>
      </div>
      <ProfileRow>
        <Avatar aria-hidden>{name.charAt(0)}</Avatar>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ ...textStyle.caption2, color: c.gray900 }}>{name}</strong>
          <span style={{ fontSize: mobileFontSize(11), fontWeight: 500, color: c.gray700 }}>
            {role}
          </span>
        </span>
        <LogoutButton type="button" onClick={logout}>
          로그아웃
        </LogoutButton>
      </ProfileRow>
    </SidebarBox>
  );
}

/** 콘솔은 admin 세션에서만 연다: 미인증 → 로그인으로, 비관리자 → 안내 + 로그아웃. */
function AdminAccessGate({ children }: { children: ReactNode }) {
  const hrefOf = useAdminHref();
  const logout = useAdminLogout();
  const { gate, refetch } = useAuthGate('admin');
  const unauthenticated = gate === 'unauthenticated';
  // 관리자 로그인은 항상 콘솔 홈으로 들어가므로 next를 붙이지 않는다.
  const redirectToLogin = useLoginRedirect({ loginPath: hrefOf('/login'), withNext: false });

  useEffect(() => {
    if (unauthenticated) redirectToLogin('guard');
  }, [unauthenticated, redirectToLogin]);

  if (gate === 'loading' || unauthenticated) return null;
  if (gate === 'error') {
    return (
      <GateBox role="alert">
        <p>관리자 정보를 확인하지 못했어요.</p>
        <Button tone="plain" small type="button" onClick={() => void refetch()}>
          다시 시도
        </Button>
      </GateBox>
    );
  }
  if (gate === 'forbidden') {
    return (
      <GateBox role="alert">
        <p>관리자 계정으로만 접근할 수 있어요.</p>
        <Button tone="plain" small type="button" onClick={logout}>
          로그아웃
        </Button>
      </GateBox>
    );
  }
  return <>{children}</>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <>
      {AdminGlobalStyles}
      <AdminAccessGate>
        <div style={{ display: 'flex', alignItems: 'stretch', width: '100%', minHeight: '100dvh' }}>
          <AdminSidebar />
          <main
            style={{
              minWidth: 0,
              flex: 1,
              padding: '80px 60px',
              display: 'flex',
              flexDirection: 'column',
              gap: 24,
              background: c.white,
            }}
          >
            {children}
          </main>
        </div>
      </AdminAccessGate>
    </>
  );
}

const GateBox = styled.div({
  minHeight: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  color: c.gray700,
});
const LogoutButton = styled.button({
  border: 0,
  background: 'transparent',
  color: c.gray500,
  ...textStyle.caption2,
  '&:hover': { color: c.gray900 },
});

const SidebarBox = styled.aside({
  width: 220,
  minWidth: 220,
  background: c.white,
  borderRight: `0.5px solid ${c.gray200}`,
  padding: '28px 18px',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  position: 'sticky',
  top: 0,
  height: '100dvh',
  overflowY: 'auto',
});

const BrandRow = styled.div({ display: 'flex', alignItems: 'center', gap: 6 });

const NavItems = styled.nav({ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 24 });
const NavItem = styled(Link, { shouldForwardProp: (prop) => prop !== 'active' })<{
  active?: boolean;
}>(({ active }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '10px 12px',
  borderRadius: 6,
  ...textStyle.subtitle,
  color: c.gray900,
  background: active
    ? `linear-gradient(90deg, ${c.overlaySemo} 0%, ${c.overlayWhiteSoft} 100%)`
    : 'transparent',
}));

const ProfileRow = styled.div({ display: 'flex', alignItems: 'center', gap: 10 });
const Avatar = styled.span({
  width: 34,
  height: 34,
  borderRadius: '50%',
  background: c.paleBlue,
  color: c.primary,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  ...textStyle.caption2,
});
