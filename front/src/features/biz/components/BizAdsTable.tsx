'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { LoadingState } from '@/components/common/LoadingState';
import { Button } from '@/components/common/Primitives';
import { useBizHref } from '@/components/biz/BizShell';
import { AdStatusBadge, BIZ_RADIUS, bizBorder } from '@/components/biz/BizUi';
import { AD_PROMOTIONS, PROMOTION_EMAIL } from '@/components/ads/AdPlacementPreview.logic';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import type { Ad } from './BizAdsPage.logic';
import type { BizAdsController } from './useBizAdsController';

// 광고 계약 표와 행 단위 액션. 목록 화면은 전체 광고를, 상세 화면은 해당 광고 한 건을 넘긴다.
export function BizAdsTable({
  controller,
  ads,
  linkToDetail = false,
}: {
  controller: BizAdsController;
  ads: Ad[];
  linkToDetail?: boolean;
}) {
  const {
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
    startContent,
  } = controller;
  const router = useRouter();
  const hrefOf = useBizHref();
  return (
    <AdsTable role="table" aria-label="광고 관리 목록">
      <TableHead role="row">
        <span role="columnheader">제목 / 계약 기간</span>
        <span role="columnheader">계약 금액</span>
        <span role="columnheader" style={{ justifySelf: 'end', width: 80 }}>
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
            <Button tone="plain" small type="button" onClick={() => void refetchContracts()}>
              다시 시도
            </Button>
          </span>
        </TableRow>
      )}
      {!contractsLoading && !contractsError && ads.length === 0 && (
        <TableRow role="row">
          <span>등록된 광고가 없어요. 광고를 추가해보세요.</span>
        </TableRow>
      )}
      {!contractsLoading &&
        !contractsError &&
        ads.map((ad) => (
          <TableRow key={ad.id} role="row" clickable={linkToDetail}>
            <span role="cell">
              {linkToDetail ? (
                <RowLink href={hrefOf(`/ads/${encodeURIComponent(ad.id)}`)}>{ad.title}</RowLink>
              ) : (
                ad.title
              )}
              <RowMeta>
                {[productNameOf(ad), `${ad.startDate.slice(0, 10)} ~ ${ad.endDate.slice(0, 10)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </RowMeta>
              {AD_PROMOTIONS.filter(({ key }) => ad[key]).map(({ key, name, material }) => (
                <RowMeta key={key}>
                  {name}: {material} {PROMOTION_EMAIL}으로 보내 주세요.
                </RowMeta>
              ))}
            </span>
            <span role="cell">{ad.paidAmount.toLocaleString()}원</span>
            <StatusCell role="cell">
              <AdStatusBadge label={statusLabel(ad)} />
            </StatusCell>
            <ActionCell role="cell">
              {needsContent(ad) && (
                <Button type="button" tone="outline" small onClick={() => startContent(ad)}>
                  이미지 등록
                </Button>
              )}
              <Button
                type="button"
                small
                onClick={() => router.push(hrefOf(`/reports?adId=${encodeURIComponent(ad.id)}`))}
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
            </ActionCell>
          </TableRow>
        ))}
    </AdsTable>
  );
}

const AdsTable = styled.div({
  overflow: 'hidden',
  border: bizBorder,
  borderRadius: BIZ_RADIUS,
});
const TableRow = styled('div', { shouldForwardProp: (prop) => prop !== 'clickable' })<{
  clickable?: boolean;
}>(({ clickable }) => ({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: 'minmax(180px, 1fr) 180px 100px 140px',
  alignItems: 'center',
  minHeight: 56,
  padding: '8px 16px',
  borderTop: `1px solid ${c.gray200}`,
  ...textStyle.body,
  ...(clickable ? { '&:hover': { background: c.gray100 } } : {}),
}));
// 링크 영역을 행 전체로 넓혀 행 어디를 눌러도 상세로 이동한다.
const RowLink = styled(Link)({
  color: 'inherit',
  textDecoration: 'none',
  '&::after': { content: '""', position: 'absolute', inset: 0 },
});
const ActionCell = styled.span({
  position: 'relative',
  zIndex: 1,
  display: 'flex',
  justifyContent: 'flex-end',
  justifySelf: 'end',
  gap: 8,
});
const FullSpan = styled.div({ gridColumn: '1 / -1' });
const TableHead = styled(TableRow)({
  minHeight: 48,
  borderTop: 0,
  background: c.gray100,
  ...textStyle.h1,
});
const StatusCell = styled.span({ justifySelf: 'end', width: 80, textAlign: 'right' });
const RowMeta = styled.small({ display: 'block', ...textStyle.metaText, color: c.gray500 });
