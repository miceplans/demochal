'use client';

import { useMemo, useState } from 'react';
import styled from '@emotion/styled';
import { textStyle } from '@/styles/typography';
import { colors as c } from '@/styles/design';
import { PrimaryButton } from '@/components/biz/BizShell';
import { FilterBar, SearchInput, Segments } from '@/components/biz/BizUi';
import { Footnote, HeaderRow, ManageBody, ManageSection } from './BizAdsPage.styles';
import { BizAdsTable } from './BizAdsTable';
import type { BizAdsController } from './useBizAdsController';

type StatusFilter = 'all' | 'running' | 'action' | 'ended';
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'running', label: '진행·시작 대기' },
  { value: 'action', label: '조치 필요' },
  { value: 'ended', label: '종료·정지' },
];

// 광고 목록 화면(/ads): 내 광고 전체를 검색·상태로 거르고, 행을 누르면 광고별 상세(/ads/[id])로 이동한다.
export function BizAdsManageScreen({ controller }: { controller: BizAdsController }) {
  const { priceNotices, contracts, openProducts, statusLabel, productNameOf } = controller;
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const filteredContracts = useMemo(() => {
    const term = keyword.trim().toLowerCase();
    return contracts.filter((ad) => {
      const label = statusLabel(ad);
      const group: StatusFilter =
        label === '진행중' || label === '시작 대기'
          ? 'running'
          : label === '결제 대기' || label === '이미지 등록 필요'
            ? 'action'
            : 'ended';
      return (
        (statusFilter === 'all' || statusFilter === group) &&
        (!term ||
          ad.title.toLowerCase().includes(term) ||
          (productNameOf(ad) ?? '').toLowerCase().includes(term))
      );
    });
    // statusLabel/productNameOf는 렌더마다 새로 만들어지지만 contracts·상품 목록에만 의존한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contracts, keyword, statusFilter]);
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
        <FilterBar>
          <SearchInput
            type="search"
            aria-label="광고 검색"
            placeholder="광고명·상품명으로 검색"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <Segments
            label="광고 상태"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <ResultCount>{filteredContracts.length.toLocaleString()}건</ResultCount>
        </FilterBar>
        <BizAdsTable controller={controller} ads={filteredContracts} linkToDetail />
        <Footnote>
          기존 계약의 결제 금액과 기간은 단가가 변경되어도 유지됩니다. 새 계약에는 신청 시점의 최신
          단가가 적용됩니다.
        </Footnote>
      </ManageSection>
    </ManageBody>
  );
}

const ResultCount = styled.span({ ...textStyle.metaText, color: c.gray500, marginLeft: 'auto' });
