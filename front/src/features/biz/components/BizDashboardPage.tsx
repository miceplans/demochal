'use client';

import { useState } from 'react';
import styled from '@emotion/styled';
import { LoadingState } from '@/components/common/LoadingState';
import { generated } from '@semochal/api-client';
import { BizChart } from '@/components/biz/BizChart';
import { BizContent, BizLink, PageTitle, PrimaryButton } from '@/components/biz/BizShell';
import {
  AdStatusBadge,
  BizCard,
  CardHeader,
  CardTitle,
  DeltaText,
  EmptyNote,
  KpiLabel,
  KpiValue,
  Segments,
  TextLink,
  bizBorder,
} from '@/components/biz/BizUi';
import { won } from '@/data/biz-design';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { apiErrorMessage } from '@/lib/api-error';
import { useRegisterBillingCard } from '../useRegisterBillingCard';

type Range = '7' | '30' | 'all';
const RANGE_OPTIONS: { value: Range; label: string }[] = [
  { value: '7', label: '7일' },
  { value: '30', label: '30일' },
  { value: 'all', label: '전체' },
];
const DAY_MS = 86_400_000;
const monthDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const percent = (value: number) => `${value}%`;
const daysLeftLabel = (endDate: string) => {
  const days = Math.ceil((new Date(endDate).getTime() - Date.now()) / DAY_MS);
  return days <= 0 ? 'D-DAY' : `D-${days}`;
};
const conversion = (to: number, from: number) =>
  from > 0 ? `${Math.round((to / from) * 1000) / 10}%` : '—';

export function BizDashboardPage() {
  const dashboardQuery = generated.useGetBizDashboard();
  const cardsQuery = generated.useListPaymentCards();
  const { register, registering } = useRegisterBillingCard();
  const [range, setRange] = useState<Range>('30');
  const data = dashboardQuery.data?.data;
  const card = cardsQuery.data?.data[0];

  if (dashboardQuery.isError)
    return (
      <BizContent>
        <p role="alert">
          {apiErrorMessage(dashboardQuery.error, '대시보드 데이터를 불러오지 못했습니다.')}
        </p>
      </BizContent>
    );
  if (!data)
    return (
      <BizContent>
        <LoadingState label="대시보드를 불러오는 중입니다." />
      </BizContent>
    );

  const kpis = data.kpis;
  const trendDaily = data.trend?.daily ?? [];
  const trendRows =
    range === 'all'
      ? (data.trend?.monthly ?? [])
      : trendDaily.slice(-Number(range)).map((d) => ({ label: monthDay(d.date), ...d }));
  const funnel = data.funnel;
  const funnelSteps = funnel
    ? [
        { label: '조회', value: funnel.views },
        { label: '북마크', value: funnel.bookmarks },
        { label: '신청', value: funnel.applications },
        { label: '선정', value: funnel.accepted },
      ]
    : [];
  const topPostings = data.topPostings ?? [];
  const deadlines = data.deadlines ?? [];
  const activeAds = data.activeAds ?? [];
  const adDaily = data.adDaily ?? [];
  const latestPayment = data.payments?.[0];

  return (
    <BizContent style={{ gap: 24 }}>
      <PageTitle style={{ margin: 0 }}>대시보드</PageTitle>

      <KpiGrid aria-label="핵심 지표">
        <Kpi>
          <KpiLabel>운영 중인 공고</KpiLabel>
          <KpiValue>{(kpis?.activePostings ?? 0).toLocaleString()}개</KpiValue>
          <BizLink href="/postings">
            <TextLink>공고 관리</TextLink>
          </BizLink>
        </Kpi>
        <Kpi>
          <KpiLabel>새 신청 (최근 7일)</KpiLabel>
          <KpiValue>{(kpis?.newApplications.value ?? 0).toLocaleString()}건</KpiValue>
          <DeltaText percent={kpis?.newApplications.deltaPercent} />
        </Kpi>
        <Kpi>
          <KpiLabel>검토 대기</KpiLabel>
          <KpiValue>{(kpis?.pendingReview ?? 0).toLocaleString()}건</KpiValue>
          <BizLink href="/applications/responses/pending">
            <TextLink>신청자 응답 보기</TextLink>
          </BizLink>
        </Kpi>
        <Kpi>
          <KpiLabel>이번 주 조회수</KpiLabel>
          <KpiValue>{(kpis?.weeklyViews.value ?? 0).toLocaleString()}회</KpiValue>
          <DeltaText percent={kpis?.weeklyViews.deltaPercent} />
        </Kpi>
      </KpiGrid>

      <MainGrid>
        <BizCard aria-labelledby="trend-title">
          <CardHeader>
            <CardTitle id="trend-title">조회수·신청수 추이</CardTitle>
            <Segments label="기간" options={RANGE_OPTIONS} value={range} onChange={setRange} />
          </CardHeader>
          <BizChart
            ariaLabel={`${RANGE_OPTIONS.find((o) => o.value === range)?.label} 조회수·신청수 추이`}
            labels={trendRows.map((row) => row.label)}
            series={[
              { label: '조회수', kind: 'bar', values: trendRows.map((row) => row.views) },
              {
                label: '신청수',
                kind: 'line',
                axis: 'right',
                values: trendRows.map((row) => row.applications),
              },
            ]}
            height={240}
          />
        </BizCard>
        <BizCard aria-labelledby="todo-title">
          <CardTitle id="todo-title">오늘 할 일</CardTitle>
          <TodoList>
            <li>
              <BizLink href="/applications/responses/pending">
                <Ellipsis>검토 대기 신청</Ellipsis>
                <strong>{(kpis?.pendingReview ?? 0).toLocaleString()}건</strong>
              </BizLink>
            </li>
            <li>
              <BizLink href="/applications">
                <Ellipsis>최근 7일 새 신청</Ellipsis>
                <strong>{(kpis?.newApplications.value ?? 0).toLocaleString()}건</strong>
              </BizLink>
            </li>
          </TodoList>
          <SubTitle>마감 임박 (7일 이내)</SubTitle>
          {deadlines.length === 0 ? (
            <EmptyNote>7일 안에 마감되는 공고가 없어요.</EmptyNote>
          ) : (
            <TodoList>
              {deadlines.map((posting) => (
                <li key={posting.id}>
                  <BizLink href={`/postings/${posting.id}`}>
                    <Dday>{daysLeftLabel(posting.endDate)}</Dday>
                    <Ellipsis>{posting.title}</Ellipsis>
                    <Muted>신청 {posting.applications.toLocaleString()}</Muted>
                  </BizLink>
                </li>
              ))}
            </TodoList>
          )}
        </BizCard>
      </MainGrid>

      <HalfGrid>
        <BizCard aria-labelledby="top-title">
          <CardHeader>
            <CardTitle id="top-title">공고 성과 TOP 5</CardTitle>
            <BizLink href="/postings">
              <TextLink>전체 공고</TextLink>
            </BizLink>
          </CardHeader>
          {topPostings.length === 0 ? (
            <EmptyNote>등록된 공고가 없어요.</EmptyNote>
          ) : (
            <Table role="table" aria-label="공고 성과 TOP 5">
              <TableRow role="row" data-head>
                <span role="columnheader">공고명</span>
                <span role="columnheader">조회</span>
                <span role="columnheader">신청</span>
                <span role="columnheader">북마크</span>
              </TableRow>
              {topPostings.map((posting) => (
                <TableRow role="row" key={posting.id}>
                  <Ellipsis role="cell">
                    <BizLink href={`/postings/${posting.id}`}>{posting.title}</BizLink>
                  </Ellipsis>
                  <span role="cell">{posting.views.toLocaleString()}</span>
                  <span role="cell">{posting.applications.toLocaleString()}</span>
                  <span role="cell">{posting.bookmarks.toLocaleString()}</span>
                </TableRow>
              ))}
            </Table>
          )}
        </BizCard>
        <BizCard aria-labelledby="funnel-title">
          <CardTitle id="funnel-title">전환 퍼널</CardTitle>
          {funnelSteps.every((step) => step.value === 0) ? (
            <EmptyNote>아직 조회·신청 기록이 없어요.</EmptyNote>
          ) : (
            <Funnel>
              {funnelSteps.map((step, i) => {
                const prev = funnelSteps[i - 1];
                const width = funnelSteps[0]?.value
                  ? Math.max(2, (step.value / funnelSteps[0].value) * 100)
                  : 0;
                return (
                  <li key={step.label}>
                    <FunnelHead>
                      <span>{step.label}</span>
                      <strong>{step.value.toLocaleString()}</strong>
                      {prev && (
                        <Muted style={{ marginLeft: 'auto' }}>
                          이전 단계 대비 {conversion(step.value, prev.value)}
                        </Muted>
                      )}
                    </FunnelHead>
                    <FunnelTrack>
                      <div style={{ width: `${width}%` }} />
                    </FunnelTrack>
                  </li>
                );
              })}
            </Funnel>
          )}
        </BizCard>
      </HalfGrid>

      <BizCard aria-labelledby="ads-title">
        <CardHeader>
          <CardTitle id="ads-title">진행중인 광고</CardTitle>
          <BizLink href="/ads">
            <TextLink>광고 관리</TextLink>
          </BizLink>
        </CardHeader>
        <AdsGrid>
          <AdSummary>
            <KpiLabel>광고 노출수 (누적)</KpiLabel>
            <KpiValue>{(data.adExposure?.value ?? 0).toLocaleString()}회</KpiValue>
            <DeltaText percent={data.adExposure?.deltaPercent} suffix="최근 7일, 직전 7일 대비" />
            <BizChart
              ariaLabel="최근 14일 광고 노출수와 클릭률"
              labels={adDaily.map((row) => monthDay(row.date))}
              series={[
                { label: '노출', kind: 'bar', values: adDaily.map((row) => row.impressions) },
                {
                  label: '클릭률',
                  kind: 'line',
                  axis: 'right',
                  values: adDaily.map((row) => row.ctr),
                  format: percent,
                },
              ]}
              height={200}
              emptyText="최근 14일 광고 노출이 없어요."
            />
          </AdSummary>
          {activeAds.length === 0 ? (
            <EmptyNote>진행중인 광고가 없어요.</EmptyNote>
          ) : (
            <Table role="table" aria-label="진행중인 광고">
              <TableRow role="row" data-head data-ads>
                <span role="columnheader">광고명</span>
                <span role="columnheader">상태</span>
                <span role="columnheader">노출</span>
                <span role="columnheader">클릭</span>
                <span role="columnheader">관리</span>
              </TableRow>
              {activeAds.map((ad) => (
                <TableRow role="row" data-ads key={ad.id}>
                  <Ellipsis role="cell">
                    {ad.title}
                    <Muted style={{ display: 'block' }}>
                      {ad.startDate.slice(0, 10).replaceAll('-', '.')} ~{' '}
                      {ad.endDate.slice(0, 10).replaceAll('-', '.')}
                    </Muted>
                  </Ellipsis>
                  <span role="cell">
                    <AdStatusBadge label="진행중" />
                  </span>
                  <span role="cell">{(ad.impressions ?? 0).toLocaleString()}</span>
                  <span role="cell">{(ad.clicks ?? 0).toLocaleString()}</span>
                  <span role="cell">
                    <BizLink href={`/reports?adId=${encodeURIComponent(ad.id)}`}>
                      <TextLink>리포트</TextLink>
                    </BizLink>
                  </span>
                </TableRow>
              ))}
            </Table>
          )}
        </AdsGrid>
      </BizCard>

      <PaymentLine aria-label="결제 요약">
        <strong>결제</strong>
        {card ? (
          <span>
            {card.cardName ?? '등록된 카드'} {card.maskedNumber}
          </span>
        ) : (
          <>
            <Muted>등록된 결제수단이 없어요.</Muted>
            <PrimaryButton type="button" disabled={registering} onClick={() => void register()}>
              {registering ? '처리 중…' : '결제수단 등록'}
            </PrimaryButton>
          </>
        )}
        <Divider aria-hidden />
        {latestPayment ? (
          <Ellipsis>
            최근 결제 {latestPayment.name}{' '}
            <span style={{ color: latestPayment.amount > 0 ? c.green : c.red }}>
              {won(latestPayment.amount)}
            </span>
          </Ellipsis>
        ) : (
          <Muted>결제 내역이 없어요.</Muted>
        )}
        <BizLink href="/billing" style={{ marginLeft: 'auto', flexShrink: 0 }}>
          <TextLink>결제 내역 보기</TextLink>
        </BizLink>
      </PaymentLine>
    </BizContent>
  );
}

const KpiGrid = styled.section({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: 16,
  '@media (max-width: 960px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
});
const Kpi = styled(BizCard)({ gap: 8 }).withComponent('div');
const MainGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
  gap: 16,
  '@media (max-width: 960px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});
const HalfGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 16,
  '@media (max-width: 960px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});
const AdsGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)',
  gap: 24,
  alignItems: 'start',
  '@media (max-width: 960px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});
const AdSummary = styled.div({ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 });
const SubTitle = styled.h3({ margin: 0, ...textStyle.h3, color: c.gray900 });
const TodoList = styled.ul({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  a: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '12px 14px',
    border: bizBorder,
    borderRadius: 8,
    ...textStyle.caption,
    color: c.gray900,
    '&:hover': { background: c.gray50 },
  },
  strong: { ...textStyle.h3, color: c.primary },
});
const Dday = styled.span({ flexShrink: 0, ...textStyle.overline, color: c.primary });
const Ellipsis = styled.span({
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
const Muted = styled.span({ ...textStyle.metaText, color: c.gray500, flexShrink: 0 });
const Table = styled.div({ border: bizBorder, borderRadius: 8, overflow: 'hidden' });
const TableRow = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 64px 64px 64px',
  alignItems: 'center',
  gap: 8,
  minHeight: 48,
  padding: '8px 14px',
  ...textStyle.caption,
  color: c.gray900,
  '& + &': { borderTop: `1px solid ${c.gray100}` },
  '&[data-head]': { minHeight: 40, background: c.gray50, ...textStyle.overline, color: c.gray700 },
  '&[data-ads]': { gridTemplateColumns: 'minmax(0, 1fr) 64px 64px 56px 56px' },
  a: { color: 'inherit' },
});
const Funnel = styled.ol({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});
const FunnelHead = styled.div({
  display: 'flex',
  alignItems: 'baseline',
  gap: 8,
  ...textStyle.caption,
  color: c.gray700,
  strong: { ...textStyle.h3, color: c.gray900 },
});
const FunnelTrack = styled.div({
  marginTop: 6,
  height: 10,
  borderRadius: 6,
  background: c.gray100,
  div: { height: '100%', borderRadius: 6, background: c.primary },
});
const PaymentLine = styled.section({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  minHeight: 56,
  padding: '10px 20px',
  border: bizBorder,
  borderRadius: 12,
  ...textStyle.caption,
  color: c.gray900,
  '& > strong': { ...textStyle.h3 },
});
const Divider = styled.span({ width: 1, height: 16, background: c.gray200 });
