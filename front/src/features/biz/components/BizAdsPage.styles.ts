'use client';

import styled from '@emotion/styled';
import { BizContent } from '@/components/biz/BizShell';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// 목록·상품 화면이 공유하는 헤더 행.
const HeaderRow = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
});

// 목록·상세 화면이 공유하는 본문 레이아웃.
const ManageBody = styled(BizContent)({ maxWidth: 1100, gap: 48 });
const ManageSection = styled.section({ display: 'flex', flexDirection: 'column', gap: 16 });
const Footnote = styled.p({ margin: 0, ...textStyle.metaText, color: c.gray500 });

// 결제 팝업과 광고명 모달이 공유하는 액션 버튼.
const PopupAction = styled('button', { shouldForwardProp: (prop) => prop !== 'secondary' })<{
  secondary?: boolean;
}>(({ secondary }) => ({
  height: 37,
  border: secondary ? `0.5px solid ${c.gray200}` : 0,
  borderRadius: 6,
  background: secondary ? c.white : c.primary,
  color: secondary ? c.gray900 : c.white,
  cursor: 'pointer',
  fontSize: secondary ? mobileFontSize(12) : mobileFontSize(13),
  fontWeight: 600,
  lineHeight: secondary ? 'normal' : 1.4,
  '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
}));

export { Footnote, HeaderRow, ManageBody, ManageSection, PopupAction };
