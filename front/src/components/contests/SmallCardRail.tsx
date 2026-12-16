import styled from '@emotion/styled';
import { mobile } from '@/styles/design';

// Figma Frame 538(홈 부트캠프 레일): 298 카드를 229로 축소한 인스턴스(글자·여백까지 0.768배) 가로 레일(간격 12).
// 카드 자체를 298로 그린 뒤 zoom으로 줄여 Figma 축소 인스턴스와 같은 비율을 낸다.
const SMALL_CARD_ZOOM = 229 / 298;
export const SmallCardRail = styled.div({
  display: 'flex',
  gap: 12,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '& > div': { flex: '0 0 298px', minWidth: 0, zoom: SMALL_CARD_ZOOM },
  [mobile]: { '& > div': { flex: '0 0 160px', zoom: 1 } },
});
