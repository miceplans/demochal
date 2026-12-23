'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { AD_PROMOTIONS } from '@/components/ads/AdPlacementPreview.logic';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { LOCAL_ERROR_TOAST_META, useToast } from '@/components/common/Toast';
import {
  AdminInlineNotice,
  AdminPageTitle,
  AdminTable,
  Badge,
  FilterBar,
  SearchFilter,
  SelectFilter,
  type AdminColumn,
} from './parts';
import { useAdminHref } from './AdminShell';
import { AdminAdCreateModal } from './AdminAdCreateModal';

const Page = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  width: '100%',
  margin: '0 auto',
  maxWidth: 1220,
});
const Preview = styled.div({
  position: 'relative',
  width: '100%',
  aspectRatio: '2440 / 990',
  overflow: 'hidden',
});
const PricingLink = styled(Link)({
  position: 'absolute',
  zIndex: 1,
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: 37,
  borderRadius: 6,
  padding: '0 16px',
  background: c.primary,
  color: c.white,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  ...textStyle.mFeatureTitle,
});

type AdRow = {
  id: string;
  location: string;
  title: string;
  price: string;
  promotions: string;
  status: string;
  rawStatus: string;
};

const statusOptionToParam: Record<string, 'active' | 'preparing' | 'paused' | 'ended'> = {
  진행중: 'active',
  준비중: 'preparing',
  중단: 'paused',
  종료: 'ended',
};
const statusLabelOf: Record<string, string> = {
  active: '진행중',
  preparing: '준비중',
  paused: '중단',
  ended: '종료',
};
const statusToneOf: Record<string, 'blue' | 'green' | 'gray' | 'red'> = {
  active: 'blue',
  preparing: 'gray',
  paused: 'red',
  ended: 'green',
};

const formatPrice = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

export function AdminAdsScreen() {
  const [query, setQuery] = useState('');
  const [statusLabel, setStatusLabel] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const toast = useToast();
  const hrefOf = useAdminHref();

  const adsQuery = generated.useListAdminAds(
    {
      q: query || undefined,
      status: statusOptionToParam[statusLabel],
    },
    { query: { meta: LOCAL_ERROR_TOAST_META } },
  );

  useEffect(() => {
    if (!adsQuery.isError) return;
    toast.error('광고 목록을 불러올 수 없어요. 잠시 후 다시 시도해주세요.');
    // isError는 재시도 후에도 true로 유지되므로, 실패마다 갱신되는 errorUpdatedAt으로 재실패 시 재알림
  }, [adsQuery.isError, adsQuery.errorUpdatedAt, toast]);

  const rows = useMemo<AdRow[]>(
    () =>
      (adsQuery.data?.data ?? []).map((ad) => ({
        id: ad.id ?? '',
        location: ad.productName || ad.productId || '',
        title: ad.title ?? '',
        price: formatPrice(ad.paidAmount ?? 0),
        promotions:
          AD_PROMOTIONS.filter(({ key }) => ad[key])
            .map(({ name }) => name)
            .join(', ') || '-',
        status: statusLabelOf[ad.status ?? ''] ?? ad.status ?? '',
        rawStatus: ad.status ?? '',
      })),
    [adsQuery.data],
  );
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  const pauseMutation = generated.usePauseAdminAd({
    mutation: {
      onSuccess: () => {
        toast.success('광고를 중단했어요.');
        setSelectedId(null);
        adsQuery.refetch();
      },
      onError: () => toast.error('광고 중단에 실패했어요', '잠시 후 다시 시도해주세요'),
    },
  });

  const handleActivity = (value: string) => {
    if (value === '광고 추가하기') {
      setCreating(true);
      return;
    }
    if (value !== '광고 중단하기') return;
    if (pauseMutation.isPending) return;
    if (!selected) {
      toast.error('광고를 먼저 선택해주세요', '목록에서 중단할 광고 행을 클릭해주세요');
      return;
    }
    if (selected.rawStatus !== 'active') {
      toast.error('진행중인 광고만 중단할 수 있어요');
      return;
    }
    pauseMutation.mutate({ id: selected.id });
  };

  const columns: AdminColumn<AdRow>[] = [
    { key: 'location', header: '위치', width: 180 },
    { key: 'title', header: '제목', width: 220 },
    { key: 'price', header: '금액', width: 140 },
    { key: 'promotions', header: '추가 옵션', width: 160 },
    {
      key: 'status',
      header: '상태',
      width: 100,
      render: (row) => <Badge tone={statusToneOf[row.rawStatus] ?? 'gray'}>{row.status}</Badge>,
    },
  ];

  return (
    <Page>
      <AdminPageTitle>광고 관리</AdminPageTitle>
      <FilterBar>
        <SearchFilter
          placeholder="광고명/기관명 검색"
          label="광고명 또는 기관명 검색"
          value={query}
          onChange={setQuery}
        />
        <SelectFilter
          label="상태"
          options={['진행중', '준비중', '중단', '종료']}
          value={statusLabel}
          onChange={setStatusLabel}
        />
        <SelectFilter
          label="활동"
          options={['광고 추가하기', '광고 중단하기']}
          onChange={handleActivity}
        />
      </FilterBar>
      {adsQuery.isPending ? (
        <AdminInlineNotice>불러오는 중...</AdminInlineNotice>
      ) : adsQuery.isError ? null : rows.length === 0 ? (
        <AdminInlineNotice>조건에 맞는 광고가 없어요.</AdminInlineNotice>
      ) : (
        <AdminTable
          columns={columns}
          rows={rows}
          onRowClick={(row) => setSelectedId((current) => (current === row.id ? null : row.id))}
          selectedRowId={selectedId}
        />
      )}
      {creating && (
        <AdminAdCreateModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void adsQuery.refetch();
          }}
        />
      )}
      <Preview>
        <Image
          src="/assets/ads-preview.webp"
          alt="광고 노출 미리보기"
          fill
          priority
          sizes="1220px"
          style={{ objectFit: 'cover' }}
        />
        <PricingLink href={hrefOf('/ad-pricing/pricing')}>광고비 관리</PricingLink>
      </Preview>
    </Page>
  );
}
