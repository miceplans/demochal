'use client';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { Logo } from '@/components/biz/BizShell';
import { BizInquiryForm } from '@/components/biz/BizInquiryForm';

export function BizOperationsPage({ titleAs }: { titleAs?: 'h1' | 'h2' }) {
  return (
    <Wrap>
      <TopBlock>
        <Header>
          <Logo size={11} />
          <Title as={titleAs}>온라인 상담 및 견적 문의</Title>
        </Header>
        <BizInquiryForm />
      </TopBlock>
    </Wrap>
  );
}

const Wrap = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 32,
  alignItems: 'center',
});
const TopBlock = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  alignItems: 'center',
  justifyContent: 'center',
  padding: '32px 0',
  width: 500,
  maxWidth: '100%',
});
const Header = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  alignItems: 'center',
});
const Title = styled.h1({ ...textStyle.display, color: c.gray900 });
