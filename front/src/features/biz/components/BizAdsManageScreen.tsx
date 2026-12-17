'use client';

import { textStyle } from '@/styles/typography';
import { PrimaryButton } from '@/components/biz/BizShell';
import { Footnote, HeaderRow, ManageBody, ManageSection } from './BizAdsPage.styles';
import { BizAdsTable } from './BizAdsTable';
import type { BizAdsController } from './useBizAdsController';

// 광고 목록 화면(/ads): 내 광고 전체를 보여주고, 행을 누르면 광고별 상세(/ads/[id])로 이동한다.
export function BizAdsManageScreen({ controller }: { controller: BizAdsController }) {
  const { priceNotices, contracts, openProducts } = controller;
  return (
    <ManageBody>
      {priceNotices.map((notice) => (
        <p role="status" key={notice.id}>
          {String(
            notice.payload.message ??
              '광고 단가가 변경되었습니다. 기존 계약의 금액과 기간은 유지됩니다.',
          )}
        </p>
      ))}
      <ManageSection aria-labelledby="ad-management-title">
        <HeaderRow>
          <h1 id="ad-management-title" style={{ margin: 0, ...textStyle.h1_2 }}>
            광고 관리
          </h1>
          <PrimaryButton type="button" onClick={openProducts}>
            광고 추가
          </PrimaryButton>
        </HeaderRow>
        <BizAdsTable controller={controller} ads={contracts} linkToDetail />
        <Footnote>
          기존 계약의 결제 금액과 기간은 단가가 변경되어도 유지됩니다. 새 계약에는 신청 시점의 최신
          단가가 적용됩니다.
        </Footnote>
      </ManageSection>
    </ManageBody>
  );
}
