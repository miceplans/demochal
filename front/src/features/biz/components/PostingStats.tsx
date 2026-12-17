import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { useState } from 'react';
import { colors as c } from '@/styles/design';

export function PostingStats({ id }: { id: string }) {
  const [period, setPeriod] = useState(6);
  const query = generated.useGetMyChallengeStats(id);
  if (query.isPending) return <p role="status">통계를 불러오는 중입니다.</p>;
  if (query.isError || query.data?.status !== 200)
    return (
      <Panel role="alert">
        통계를 불러오지 못했습니다.{' '}
        <button type="button" onClick={() => void query.refetch()}>
          다시 시도
        </button>
      </Panel>
    );
  const stats = query.data.data;
  const months = (stats.monthlyExposure ?? []).slice(-period);
  const peak = Math.max(0, ...months.map((m) => m.value ?? 0));
  const groups = stats.applicantDistribution ?? [];
  return (
    <Grid>
      <Panel aria-label="조회 및 북마크">
        <Summary>
          <div>
            누적 조회수
            <strong>
              {(stats.exposure?.value ?? stats.clicks.value).toLocaleString('ko-KR')}회
            </strong>
          </div>
          <div>
            북마크<strong>{stats.bookmarks.value.toLocaleString('ko-KR')}개</strong>
          </div>
        </Summary>
        <Row>
          <h3>월별 조회수</h3>
          <div>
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
          </div>
        </Row>
        {peak > 0 ? (
          <Bars aria-label="월별 조회수">
            {months.map(({ label, value = 0 }, i) => (
              <li key={label ?? i}>
                <b>{value.toLocaleString('ko-KR')}</b>
                <div
                  style={{
                    height: value ? Math.max(3, (100 * value) / peak) : 0,
                    background: value === peak ? c.primary : c.lightBlue,
                  }}
                />
                <span>{label}</span>
              </li>
            ))}
          </Bars>
        ) : (
          <p>최근 {period}개월 동안 조회가 없습니다.</p>
        )}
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
  border: '1px solid ' + c.gray200,
  borderRadius: 18,
  color: c.gray900,
  fontSize: 14,
  minWidth: 0,
  h3: { margin: 0, fontSize: 16 },
  p: { margin: '36px 0', textAlign: 'center', color: c.gray700 },
  button: {
    padding: '8px 10px',
    fontSize: 13,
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
    fontSize: 22,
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
const Bars = styled.ul({
  display: 'flex',
  alignItems: 'end',
  listStyle: 'none',
  padding: 0,
  margin: '22px 0 0',
  fontSize: 12,
  color: c.gray700,
  li: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    flexDirection: 'column',
    gap: 7,
    overflowWrap: 'anywhere',
    textAlign: 'center',
  },
  'li div': { width: '62%', maxWidth: 42, borderRadius: '6px 6px 0 0' },
});
const Group = styled.div({
  marginTop: 20,
  '>div+div': {
    marginTop: 8,
    borderRadius: 6,
    background: c.gray100,
    div: { height: 9, borderRadius: 6, background: c.primary },
  },
});
