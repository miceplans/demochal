import { theme } from './theme';
export const colors = {
  primary: theme.colors.semo,
  primaryHover: theme.colors.semoHover,
  primaryDark: theme.colors.semoDark,
  primaryDeep: theme.colors.semoDeep,
  paleBlue: theme.colors.paleBlue,
  surface: theme.colors.surface,
  white: theme.colors.background,
  lightBlue: theme.colors.lightBlue,
  green: theme.colors.green,
  lightGreen: theme.colors.lightGreen,
  red: theme.colors.red,
  lightRed: theme.colors.lightRed,
  amber: theme.colors.amber,
  lightAmber: theme.colors.lightAmber,
  gray50: theme.colors.gray[50],
  gray100: theme.colors.gray[100],
  gray200: theme.colors.gray[200],
  gray300: theme.colors.gray[300],
  gray500: theme.colors.gray[500],
  gray700: theme.colors.gray[700],
  gray900: theme.colors.gray[900],
  overlayWhite: theme.colors.overlayWhite,
  overlayBlack: theme.colors.overlayBlack,
  overlayWhiteSoft: theme.colors.overlayWhiteSoft,
  overlayWhiteHero: theme.colors.overlayWhiteHero,
  overlaySemo: theme.colors.overlaySemo,
  overlayDim: theme.colors.overlayDim,
  overlayBlackSoft: theme.colors.overlayBlackSoft,
  overlayDark: theme.colors.overlayDark,
  overlayScrim: theme.colors.overlayScrim,
};
export const shadows = {
  toast: theme.shadow.toast,
  focus: theme.shadow.focus,
  carouselNav: theme.shadow.carouselNav,
  modal: theme.shadow.modal,
  card: theme.shadow.card,
  cardHover: theme.shadow.cardHover,
};
export const mobile = '@media (max-width: 480px)';
// 모바일(≤480px)에서 모든 텍스트를 1px 키우는 전역 스위치(#1230).
// globals.css가 이 브레이크포인트에서 --mobile-font-bump를 1px로 올리면
// calc를 쓰는 모든 font-size가 함께 커진다. 데스크톱에서는 fallback 0px로 원래 크기.
export const mobileFontSize = (px: number) => `calc(${px}px + var(--mobile-font-bump, 0px))`;
