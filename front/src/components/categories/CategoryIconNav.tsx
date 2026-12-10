'use client';
import Image from 'next/image';
import Link from 'next/link';
import styled from '@emotion/styled';
import { mobile, colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { CHALLENGE_THEMES, themeHref, themeIcon } from './challenge-themes';

/** 홈 상단 광고 아래 카테고리 아이콘 줄. 모바일은 가로로 넘긴다. */
export function CategoryIconNav() {
  return (
    <Nav aria-label="공모전 카테고리">
      {CHALLENGE_THEMES.map(({ slug, label }) => (
        <Item key={slug} href={themeHref(slug)}>
          <span className="tile">
            <Image src={themeIcon(slug)} alt="" width={28} height={28} />
          </span>
          {label}
        </Item>
      ))}
    </Nav>
  );
}

const Nav = styled.nav({
  display: 'flex',
  justifyContent: 'space-between',
  maxWidth: 1200,
  margin: '0 auto',
  [mobile]: {
    justifyContent: 'flex-start',
    gap: 4,
    padding: '0 16px',
    overflowX: 'auto',
    scrollbarWidth: 'none',
  },
});
const Item = styled(Link)({
  ...textStyle.caption,
  flex: '0 0 84px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  color: c.gray700,
  whiteSpace: 'nowrap',
  '.tile': {
    width: 52,
    height: 52,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    background: c.gray50,
    transition: 'background 0.15s ease, transform 0.2s ease',
  },
  '&:hover .tile': { background: c.paleBlue, transform: 'translateY(-3px)' },
  '&:focus-visible': { outline: `2px solid ${c.primary}`, outlineOffset: 4, borderRadius: 8 },
  '@media (prefers-reduced-motion: reduce)': {
    '.tile': { transition: 'none' },
    '&:hover .tile': { transform: 'none' },
  },
  [mobile]: { ...textStyle.mInfoText, flex: '0 0 76px', '.tile': { width: 48, height: 48 } },
});
