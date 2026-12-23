import { Button } from '@/components/common/Primitives';
import { BizChart } from '@/components/biz/BizChart';
import { BIZ_RADIUS, bizBorder } from '@/components/biz/BizUi';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { useState } from 'react';
import { colors as c, mobileFontSize } from '@/styles/design';

export function PostingStats({ id }: { id: string }) {
  const [period, setPeriod] = useState(6);
  const query = generated.useGetMyChallengeStats(id);
  if (query.isPending) return <p role="status">통계를 불러오는 중입니다.</p>;
  if (query.isError || query.data?.status !== 200)
    return (
      <Panel role="alert">
        통계를 불러오지 못했습니다.{' '}
        <Button tone="plain" small type="button" onClick={() => void query.refetch()}>
          다시 시도
        </Button>
      </Panel>
    );
  const stats = query.data.data;
  const months = (stats.monthlyExposure ?? []).slice(-period);
  const views = stats.exposure?.value ?? stats.clicks?.value;
  const bookmarks = stats.bookmarks?.value;
  const groups = stats.applicantDistribution ?? [];
  return (
    <Grid>
      <Panel aria-label="조회 및 북마크">
        <Summary>
          <div>
            누적 조회수
            <strong>{views == null ? '—' : views.toLocaleString('ko-KR') + '회'}</strong>
          </div>
          <div>
            북마크
            <strong>{bookmarks == null ? '—' : bookmarks.toLocaleString('ko-KR') + '개'}</strong>
          </div>
        </Summary>
        <Row>
          <h3>월별 조회수</h3>
          <Periods>
            {[3, 6].map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={period === n}
                onClick={() => setPeriod(n)}
              >
                {n}개월
              </button>
            ))}
          </Periods>
        </Row>
        <BizChart
          ariaLabel={`최근 ${period}개월 월별 조회수`}
          labels={months.map((m) => m.label ?? '')}
          series={[{ label: '조회수', kind: 'bar', values: months.map((m) => m.value ?? 0) }]}
          emptyText={`최근 ${period}개월 동안 조회가 없습니다.`}
        />
      </Panel>
      <Panel aria-label="지원자 분포">
        <h3>지원자 분포</h3>
        {groups.length ? (
          groups.map(({ label, value = 0 }, i) => (
            <Group key={i}>
              <Row>
                {label ?? '미지정'}
                <strong>{value}%</strong>
              </Row>
              <div>
                <div style={{ width: value + '%' }} />
              </div>
            </Group>
          ))
        ) : (
          <p>아직 지원자가 없습니다.</p>
        )}
      </Panel>
    </Grid>
  );
}

const Grid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 320px),1fr))',
  gap: 16,
  width: '100%',
});
const Panel = styled.section({
  padding: 20,
  border: bizBorder,
  borderRadius: BIZ_RADIUS,
  color: c.gray900,
  fontSize: mobileFontSize(14),
  minWidth: 0,
  h3: { margin: 0, fontSize: mobileFontSize(16) },
  p: { margin: '36px 0', textAlign: 'center', color: c.gray700 },
  button: {
    border: 0,
    padding: '8px 10px',
    fontSize: mobileFontSize(13),
    borderRadius: 8,
    color: c.gray700,
    background: c.gray100,
    cursor: 'pointer',
    '&[aria-pressed=true]': { background: c.primary, color: c.white },
  },
});
const Summary = styled.div({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 16,
  paddingBottom: 18,
  marginBottom: 18,
  borderBottom: '1px solid ' + c.gray200,
  color: c.gray700,
  strong: {
    display: 'block',
    marginTop: 6,
    fontSize: mobileFontSize(22),
    color: c.gray900,
    overflowWrap: 'anywhere',
  },
});
const Row = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
  overflowWrap: 'anywhere',
});
const Periods = styled.div({ display: 'flex', gap: 6 });
const Group = styled.div({
  marginTop: 20,
  '>div+div': {
    marginTop: 8,
    borderRadius: 6,
    background: c.gray100,
    div: { height: 9, borderRadius: 6, background: c.primary },
  },
});
