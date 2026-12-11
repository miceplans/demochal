'use client';

import type { ReactNode } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { BizLink } from '@/components/biz/BizShell';
import { Content } from '@/components/common/UserShell';
import { Heading, Icon, Stack, Title } from '@/components/common/Primitives';
import { LoadingState } from '@/components/common/LoadingState';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// 요금 안내: 토스페이먼츠로 결제하는 디자인 제작 상품의 단가·제작 기간과,
// PG를 경유하지 않는 운영대행·광고 상품의 가격 산정 기준(요율)을 한 문서에 공개한다.
// 디자인 단가는 서버 카탈로그(GET /design-products)를 그대로 보여 준다 — 화면에 금액을 하드코딩하지 않는다.

// 운영대행 요율: 조달청 행사용역 원가 검토 기준(국가계약법 시행규칙 제8조 — 행사관리 용역
// 일반관리비율 상한 8%, 이윤 상한 10%)을 그대로 적용한다.
export const OPERATIONS_GENERAL_ADMIN_RATE = 0.08;
export const OPERATIONS_PROFIT_RATE = 0.1;

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <Heading
        style={{
          ...textStyle.h1_2,
          color: c.gray900,
          marginBottom: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Icon src="/assets/icons/bullet-icon.webp" width={8} height={23} alt="" />
        {heading}
      </Heading>
      {children}
    </section>
  );
}

export function PricingPage() {
  const productsQuery = generated.useListDesignProducts();
  const products = productsQuery.data?.status === 200 ? productsQuery.data.data : [];
  const maxPrice = products.reduce((max, p) => Math.max(max, p.price), 0);

  return (
    <Content>
      <Stack gap={24}>
        <Title
          style={{
            fontSize: mobileFontSize(32),
            fontWeight: 700,
            lineHeight: 'normal',
            color: c.gray900,
          }}
        >
          요금 안내
        </Title>
        <Body style={{ color: c.gray700 }}>
          SEMO.BIZ에서 판매하는 유료 서비스의 가격과 가격 산정 기준을 안내합니다. 견적만으로
          판매하는 상품은 없으며, 모든 금액은 아래 단가표와 요율에 따라 정해집니다.
        </Body>

        <Section heading="디자인 제작 상품 (온라인 결제)">
          <Body>
            기관회원 콘솔의 [디자인 상품] 메뉴에서 신용카드·계좌이체·간편결제로 바로 구매하는 용역형
            상품입니다. 표시 금액은 부가가치세가 포함된 최종 결제 금액이며, 추가 견적은 없습니다.
          </Body>
          {productsQuery.isPending && <LoadingState label="디자인 상품을 불러오는 중" />}
          {products.length > 0 && (
            <Table aria-label="디자인 제작 상품 단가표">
              <thead>
                <tr>
                  <th scope="col">상품</th>
                  <th scope="col">제공 내용</th>
                  <th scope="col">제작 기간</th>
                  <th scope="col">가격(부가세 포함)</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.code}>
                    <td>{p.name}</td>
                    <td>{p.description}</td>
                    <td>{p.leadTime}</td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {p.price.toLocaleString()}원
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Body>
            {[
              '가격 산정 기준: 상품별 표준 작업 범위(시안 수, 영상 길이, 수량)에 필요한 디자이너·편집자 투입 공수를 기준으로 정한 고정 단가입니다.',
              '기본 수정은 시안 확정 전 2회까지 포함되며, 표준 범위를 넘는 추가 작업은 새로운 상품으로 별도 결제합니다.',
              '제작 기간은 결제와 제작 자료(원고·로고 등) 전달이 모두 완료된 날부터 영업일 기준으로 계산합니다.',
              '최대 제공기간: 모든 상품은 결제일로부터 2개월 이내에 납품을 완료합니다. 인쇄물이 포함된 상품도 배송까지 결제일로부터 6주 이내에 완료합니다.',
              maxPrice > 0 ? `단건 결제 최고 금액: ${maxPrice.toLocaleString()}원` : null,
            ]
              .filter(Boolean)
              .join('\n')}
          </Body>
        </Section>

        <Section heading="운영대행 (토스페이먼츠 PG서비스를 경유하지 않음)">
          <Body>
            공모전·행사의 기획, 접수, 심사, 시상식 운영을 대행하는 서비스입니다. 운영대행은 계약서
            체결 후 세금계산서 발행·계좌이체로만 정산하며, 토스페이먼츠 PG서비스를 경유하지
            않습니다.
          </Body>
          <Table aria-label="운영대행 요율">
            <thead>
              <tr>
                <th scope="col">구분</th>
                <th scope="col">산정 기준</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>직접인건비</td>
                <td>투입 인력 수 × 투입 일수 × 인력 등급별 일 단가</td>
              </tr>
              <tr>
                <td>직접경비</td>
                <td>장소 대관, 장비 임차, 인쇄, 심사위원 사례비 등 실비(증빙 기준)</td>
              </tr>
              <tr>
                <td>일반관리비</td>
                <td>(직접인건비 + 직접경비) × {OPERATIONS_GENERAL_ADMIN_RATE * 100}%</td>
              </tr>
              <tr>
                <td>이윤</td>
                <td>(직접인건비 + 직접경비 + 일반관리비) × {OPERATIONS_PROFIT_RATE * 100}%</td>
              </tr>
              <tr>
                <td>부가가치세</td>
                <td>공급가액의 10% 별도</td>
              </tr>
            </tbody>
          </Table>
          <Body>
            일반관리비·이윤 요율은 「국가를 당사자로 하는 계약에 관한 법률 시행규칙」 제8조의
            행사관리 용역 기준(일반관리비 8%, 이윤 10% 상한)을 적용합니다.
          </Body>
        </Section>

        <Section heading="광고·노출 상품 (토스페이먼츠 PG서비스를 경유하지 않음)">
          <Body>
            추천 노출 등 광고·노출 상품은 토스페이먼츠 PG서비스를 경유하지 않으며, 세부 기준은{' '}
            <BizLink href="/advertising" style={{ color: c.primary }}>
              광고 운영정책
            </BizLink>
            을 따릅니다.
          </Body>
        </Section>

        <Body style={{ color: c.gray700 }}>
          취소·환불 기준은{' '}
          <BizLink href="/refund-policy" style={{ color: c.primary }}>
            환불 정책
          </BizLink>
          에서 확인할 수 있습니다. 문의: 051-783-1170 / mice@miceplans.com
        </Body>
      </Stack>
    </Content>
  );
}

const Body = styled.p({ ...textStyle.body, color: c.gray900, whiteSpace: 'pre-line' });

const Table = styled.table({
  width: '100%',
  borderCollapse: 'collapse',
  margin: '12px 0',
  ...textStyle.caption,
  color: c.gray900,
  'th, td': {
    border: `1px solid ${c.gray200}`,
    padding: '10px 12px',
    textAlign: 'left',
    verticalAlign: 'top',
  },
  th: { background: c.gray50, ...textStyle.caption2 },
});
