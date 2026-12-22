'use client';

import styled from '@emotion/styled';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { AdminCertificatesScreen } from './AdminCertificatesScreen';
import { AdminPortfolioBadgesScreen } from './AdminPortfolioBadgesScreen';
import { AdminPageTitle } from './parts';

export function AdminReviewScreen() {
  const badges = useSearchParams().get('tab') === 'badges';
  return (
    <>
      <AdminPageTitle>인증 관리</AdminPageTitle>
      <Menu aria-label="인증 관리">
        <MenuLink href="?tab=certificates" aria-current={!badges ? 'page' : undefined}>
          상장 인증
        </MenuLink>
        <MenuLink href="?tab=badges" aria-current={badges ? 'page' : undefined}>
          포트폴리오 뱃지
        </MenuLink>
      </Menu>
      {badges ? <AdminPortfolioBadgesScreen /> : <AdminCertificatesScreen />}
    </>
  );
}

const Menu = styled.nav({
  display: 'flex',
  gap: 24,
  borderBottom: `1px solid ${c.gray200}`,
});

const MenuLink = styled(Link)({
  ...textStyle.h2,
  padding: '8px 4px 14px',
  color: c.gray500,
  textDecoration: 'none',
  borderBottom: '3px solid transparent',
  marginBottom: -1,
  '&:hover': { color: c.gray900 },
  '&[aria-current="page"]': { color: c.primaryDark, borderColor: c.primary },
});
