'use client';

import { useRouter } from 'next/navigation';
import { generated } from '@semochal/api-client';
import { Button } from '@/components/common/Primitives';
import { BizChart } from '@/components/biz/BizChart';
import { BizCard, CardTitle } from '@/components/biz/BizUi';
import { LOCAL_ERROR_TOAST_META } from '@/components/common/Toast';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { LoadingState } from '@/components/common/LoadingState';
import { useBizHref } from '@/components/biz/BizShell';
import { Footnote, HeaderRow, ManageBody, ManageSection } from './BizAdsPage.styles';
import { BizAdsTable } from './BizAdsTable';
import type { BizAdsController } from './useBizAdsController';

// 광고 상세 화면(/ads/[id]): 광고 한 건의 배너·계약 정보와 수정·리포트 진입을 담당한다.
export function BizAdDetailScreen({
  controller,
  adId,
}: {
  controller: BizAdsController;
  adId: string;
}) {
  const { contracts, contractsLoading, contractsError, refetchContracts, canEdit, startContent } =
    controller;
  const router = useRouter();
  const hrefOf = useBizHref();
  const ad = contracts.find((item) => item.id === adId);
  // 이 광고의 최근 7일 노출·클릭률. 보조 정보라 실패해도 토스트를 띄우지 않는다.
  const reportQuery = generated.useGetAdReport(ad?.id ?? '', undefined, {
    query: { enabled: Boolean(ad && ad.status !== 'preparing'), meta: LOCAL_ERROR_TOAST_META },
  });
  // AI 추천 맨 앞 광고는 이미지 대신 광고 중인 공모전의 포스터를 보여준다.
  const contestQuery = generated.useGetChallenge(ad?.challengeId ?? '', {
    query: { enabled: Boolean(ad?.challengeId), meta: LOCAL_ERROR_TOAST_META },
  });
  const contestPoster =
    contestQuery.data?.status === 200 ? contestQuery.data.data.posterUrl : undefined;
  const bannerSrc = ad?.imageUrl ?? contestPoster;
  const daily = reportQuery.data?.status === 200 ? reportQuery.data.data.daily : [];
  const backButton = (
    <Button tone="plain" type="button" onClick={() => router.push(hrefOf('/ads'))}>
      광고 관리로 돌아가기
    </Button>
  );

  if (contractsLoading)
    return (
      <ManageBody>
        <LoadingState label="광고를 불러오는 중이에요." />
      </ManageBody>
    );
  if (!ad)
    return (
      <ManageBody>
        <HeaderRow>{backButton}</HeaderRow>
        {contractsError ? (
          <p role="alert">
            광고를 불러오지 못했어요.{' '}
            <Button tone="plain" small type="button" onClick={() => void refetchContracts()}>
              다시 시도
            </Button>
          </p>
        ) : (
          <p>광고를 찾을 수 없어요.</p>
        )}
      </ManageBody>
    );

  return (
    <ManageBody>
      <HeaderRow>{backButton}</HeaderRow>
      <section
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        aria-labelledby="current-ad-title"
      >
        <HeaderRow>
          <h1 id="current-ad-title" style={{ margin: 0, ...textStyle.display }}>
            현재 나의 광고
          </h1>
          <span style={{ display: 'flex', gap: 8 }}>
            <Button
              tone="plain"
              type="button"
              disabled={!canEdit(ad)}
              onClick={() => startContent(ad)}
            >
              수정하기
            </Button>
            <Button
              type="button"
              onClick={() => router.push(hrefOf(`/reports?adId=${encodeURIComponent(ad.id)}`))}
            >
              리포트 보기
            </Button>
          </span>
        </HeaderRow>
        <CurrentBanner contain={Boolean(ad.challengeId)}>
          {bannerSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bannerSrc} alt={ad.title} />
          ) : (
            <CurrentBannerEmpty>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/empty-contents.webp" alt="" />
              <p>등록된 이미지가 없어요</p>
            </CurrentBannerEmpty>
          )}
        </CurrentBanner>
      </section>
      {ad.status !== 'preparing' && (
        <BizCard aria-labelledby="ad-ctr-title">
          <CardTitle id="ad-ctr-title">최근 7일 노출·클릭률</CardTitle>
          <BizChart
            ariaLabel={`${ad.title} 최근 7일 노출수와 클릭률`}
            labels={daily.map((row) => weekdayLabel(row.date))}
            series={[
              { label: '노출', kind: 'bar', values: daily.map((row) => row.impressions) },
              {
                label: '클릭률',
                kind: 'line',
                axis: 'right',
                values: daily.map((row) => row.ctr),
                format: (value) => `${value}%`,
              },
            ]}
            height={240}
            emptyText="최근 7일 광고 노출이 없어요."
          />
        </BizCard>
      )}
      <ManageSection aria-labelledby="ad-management-title">
        <h2 id="ad-management-title" style={{ margin: 0, ...textStyle.h1_2 }}>
          광고 관리
        </h2>
        <BizAdsTable controller={controller} ads={[ad]} />
        <Footnote>기존 계약의 결제 금액과 기간은 단가가 변경되어도 유지됩니다.</Footnote>
      </ManageSection>
    </ManageBody>
  );
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 'YYYY-MM-DD'(KST 날짜) → '12/18(금)'. 날짜 문자열 그대로 요일을 계산해 시간대 영향을 받지 않는다. */
const weekdayLabel = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${WEEKDAYS[day] ?? ''})`;
};

const CurrentBanner = styled('div', { shouldForwardProp: (prop) => prop !== 'contain' })<{
  contain: boolean;
}>(({ contain }) => ({
  height: 236,
  borderRadius: 12,
  overflow: 'hidden',
  '& > img': { width: '100%', height: '100%', objectFit: contain ? 'contain' : 'cover' },
}));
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
