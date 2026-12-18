'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { BizChart } from '@/components/biz/BizChart';
import {
  AdStatusBadge,
  BIZ_RADIUS,
  BizCard,
  CardTitle,
  FilterBar,
  SearchInput,
  Segments,
  bizBorder,
} from '@/components/biz/BizUi';
import { LOCAL_ERROR_TOAST_META } from '@/components/common/Toast';
import { LoadingState } from '@/components/common/LoadingState';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { BizContent, OutlineButton, PrimaryButton, useBizHref } from '@/components/biz/BizShell';
import { Button } from '@/components/common/Primitives';
import { HeaderRow } from './BizAdsPage.styles';
import type { BizAdsController } from './useBizAdsController';

// 광고 관리(목록) 화면: 현재 광고 배너와 광고 관리 테이블, 행 단위 액션을 렌더링한다.
export function BizAdsManageScreen({ controller }: { controller: BizAdsController }) {
  const {
    priceNotices,
    currentAd,
    contracts,
    contractsLoading,
    contractsError,
    refetchContracts,
    pausingId,
    deletingId,
    pauseAd,
    deleteAd,
    needsContent,
    statusLabel,
    productNameOf,
    openProducts,
    startContent,
  } = controller;
  const router = useRouter();
  const hrefOf = useBizHref();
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
  // 광고 클릭률 차트(결제 화면에서 이동) — 진행중 광고 우선, 없으면 가장 최근 광고의 최근 7일 리포트.
  const chartAd =
    contracts.find((ad) => statusLabel(ad) === '진행중') ??
    contracts.find((ad) => ad.status !== 'preparing');
  const reportQuery = generated.useGetAdReport(chartAd?.id ?? '', undefined, {
    query: { enabled: Boolean(chartAd), meta: LOCAL_ERROR_TOAST_META },
  });
  const report = reportQuery.data?.status === 200 ? reportQuery.data.data : null;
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
      <section
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        aria-labelledby="current-ad-title"
      >
        <HeaderRow>
          <h1 id="current-ad-title" style={{ margin: 0, ...textStyle.display }}>
            현재 나의 광고
          </h1>
          <span style={{ display: 'flex', gap: 8 }}>
            <OutlineButton type="button" onClick={openProducts}>
              수정하기
            </OutlineButton>
            <PrimaryButton type="button" onClick={() => router.push(hrefOf('/reports'))}>
              리포트 보기
            </PrimaryButton>
          </span>
        </HeaderRow>
        <CurrentBanner>
          {currentAd?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={currentAd.imageUrl} alt={currentAd.title} />
          ) : (
            <CurrentBannerEmpty>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/empty-contents.webp" alt="" />
              <p>광고가 없어요</p>
            </CurrentBannerEmpty>
          )}
        </CurrentBanner>
      </section>
      {chartAd && (
        <BizCard aria-labelledby="ad-ctr-title">
          <CardTitle id="ad-ctr-title">
            최근 7일 노출·클릭률 <ChartSubject>{chartAd.title}</ChartSubject>
          </CardTitle>
          <BizChart
            ariaLabel={`${chartAd.title} 최근 7일 노출수와 클릭률`}
            labels={(report?.daily ?? []).map((row) => weekdayLabel(row.date))}
            series={[
              {
                label: '노출',
                kind: 'bar',
                values: (report?.daily ?? []).map((row) => row.impressions),
              },
              {
                label: '클릭률',
                kind: 'line',
                axis: 'right',
                values: (report?.daily ?? []).map((row) => row.ctr),
                format: (value) => `${value}%`,
              },
            ]}
            emptyText="최근 7일 광고 노출이 없어요."
          />
        </BizCard>
      )}
      <ManageSection aria-labelledby="ad-management-title">
        <HeaderRow>
          <h2 id="ad-management-title" style={{ margin: 0, ...textStyle.h1_2 }}>
            광고 관리
          </h2>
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
        <AdsTable role="table" aria-label="광고 관리 목록">
          <TableHead role="row">
            <span role="columnheader">제목 / 계약 기간</span>
            <span role="columnheader">계약 금액</span>
            <span
              role="columnheader"
              style={{ justifySelf: 'end', width: 100, textAlign: 'right' }}
            >
              상태
            </span>
            <span role="columnheader" style={{ justifySelf: 'end' }}>
              관리
            </span>
          </TableHead>
          {contractsLoading && (
            <TableRow role="row">
              <FullSpan>
                <LoadingState compact label="광고 목록을 불러오는 중이에요." />
              </FullSpan>
            </TableRow>
          )}
          {!contractsLoading && contractsError && (
            <TableRow role="row">
              <span>
                광고 목록을 불러오지 못했어요.{' '}
                <button type="button" onClick={() => void refetchContracts()}>
                  다시 시도
                </button>
              </span>
            </TableRow>
          )}
          {!contractsLoading && !contractsError && contracts.length === 0 && (
            <TableRow role="row">
              <span>등록된 광고가 없어요. 광고를 추가해보세요.</span>
            </TableRow>
          )}
          {!contractsLoading &&
            !contractsError &&
            contracts.length > 0 &&
            filteredContracts.length === 0 && (
              <TableRow role="row">
                <span>조건에 맞는 광고가 없어요.</span>
              </TableRow>
            )}
          {!contractsLoading &&
            !contractsError &&
            filteredContracts.map((ad) => (
              <TableRow key={ad.id} role="row">
                <span role="cell">
                  {ad.title}
                  <RowMeta>
                    {[
                      productNameOf(ad),
                      `${ad.startDate.slice(0, 10)} ~ ${ad.endDate.slice(0, 10)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </RowMeta>
                </span>
                <span role="cell">{ad.paidAmount.toLocaleString()}원</span>
                <StatusCell role="cell">
                  <AdStatusBadge label={statusLabel(ad)} />
                </StatusCell>
                <span role="cell" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  {needsContent(ad) && (
                    <Button type="button" tone="outline" small onClick={() => startContent(ad)}>
                      이미지 등록
                    </Button>
                  )}
                  <Button
                    type="button"
                    small
                    onClick={() =>
                      router.push(hrefOf(`/reports?adId=${encodeURIComponent(ad.id)}`))
                    }
                  >
                    리포트
                  </Button>
                  {ad.status === 'preparing' ? (
                    <Button
                      type="button"
                      tone="plain"
                      small
                      disabled={deletingId === ad.id}
                      onClick={() => void deleteAd(ad)}
                    >
                      {deletingId === ad.id ? '처리 중…' : '삭제'}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      tone="plain"
                      small
                      disabled={ad.status !== 'active' || needsContent(ad) || pausingId === ad.id}
                      onClick={() => void pauseAd(ad)}
                    >
                      {pausingId === ad.id ? '처리 중…' : '중단'}
                    </Button>
                  )}
                </span>
              </TableRow>
            ))}
        </AdsTable>
        <Footnote>
          기존 계약의 결제 금액과 기간은 단가가 변경되어도 유지됩니다. 새 계약에는 신청 시점의 최신
          단가가 적용됩니다.
        </Footnote>
      </ManageSection>
    </ManageBody>
  );
}

type StatusFilter = 'all' | 'running' | 'action' | 'ended';
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'running', label: '진행·시작 대기' },
  { value: 'action', label: '조치 필요' },
  { value: 'ended', label: '종료·정지' },
];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 'YYYY-MM-DD'(KST 날짜) → '12/18(목)'. 날짜 문자열 그대로 요일을 계산해 시간대 영향을 받지 않는다. */
const weekdayLabel = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${WEEKDAYS[day] ?? ''})`;
};

const ManageBody = styled(BizContent)({ maxWidth: 1100, gap: 48 });
const ChartSubject = styled.span({ ...textStyle.caption, color: c.gray500, marginLeft: 8 });
const ResultCount = styled.span({ ...textStyle.metaText, color: c.gray500, marginLeft: 'auto' });
const RowMeta = styled.small({ display: 'block', ...textStyle.metaText, color: c.gray500 });
const ManageSection = styled.section({ display: 'flex', flexDirection: 'column', gap: 16 });
const AdsTable = styled.div({
  overflow: 'hidden',
  border: bizBorder,
  borderRadius: BIZ_RADIUS,
});
const TableRow = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(180px, 1fr) 140px 120px 200px',
  alignItems: 'center',
  minHeight: 56,
  padding: '0 16px',
  borderTop: `1px solid ${c.gray100}`,
  ...textStyle.body,
});
const FullSpan = styled.div({ gridColumn: '1 / -1' });
const TableHead = styled(TableRow)({
  minHeight: 48,
  borderTop: 0,
  background: c.gray100,
  ...textStyle.h1,
});
const CurrentBanner = styled.div({
  height: 236,
  borderRadius: BIZ_RADIUS,
  overflow: 'hidden',
  '& > img': { width: '100%', height: '100%', objectFit: 'cover' },
});
const CurrentBannerEmpty = styled.div({
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  '& img': { width: 140, height: 'auto', objectFit: 'contain' },
  '& p': { margin: 0, color: c.gray500, ...textStyle.body },
});
const StatusCell = styled.span({ justifySelf: 'end', width: 100, textAlign: 'right' });
const Footnote = styled.p({ margin: 0, ...textStyle.metaText, color: c.gray500 });
