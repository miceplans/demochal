'use client';

import styled from '@emotion/styled';
import { BizContent } from '@/components/biz/BizShell';
import { colors as c } from '@/styles/design';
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

export { Footnote, HeaderRow, ManageBody, ManageSection };
