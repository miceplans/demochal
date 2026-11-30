'use client';
import Link from 'next/link';
import styled from '@emotion/styled';
import type { ReactNode } from 'react';
import { generated } from '@semochal/api-client';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { Button, Muted, SectionHeader } from '@/components/common/Primitives';
import { useAuth } from '@/features/auth/AuthProvider';
import { loginHref } from '@/components/auth/RequireAuth';

type BookmarkStats = NonNullable<
  Extract<generated.GetChallengeBookmarkStatsQueryResult, { status: 200 }>['data']['stats']
>;

const GROUPS = [
  { key: 'interests', title: '관심분야' },
  { key: 'stacks', title: '기술 스택' },
  { key: 'positions', title: '직무' },
  { key: 'regions', title: '지역' },
] as const;

function hasAnyEntry(stats: BookmarkStats) {
  return GROUPS.some(({ key }) => stats[key].length > 0);
}

// 공고 상세 "실시간 관심 현황" — 스크랩한 사용자들의 관심분야·기술 스택·직무·지역 분포.
// 통계는 서버가 잠금 여부(unlocked)를 판정해 낮춰주고, 잠금이면 블러 미리보기 + 입력 CTA를 보여준다.
export function ChallengeInterestStats({ challengeId }: { challengeId: string }) {
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const statsQuery = generated.useGetChallengeBookmarkStats(challengeId, {
    query: { enabled: authed },
  });
  const data = statsQuery.data?.status === 200 ? statsQuery.data.data : undefined;
  const loading = status === 'loading' || (authed && statsQuery.isPending);

  return (
    <Section data-component="challenge-interest-stats">
      <SectionHeader
        title="실시간 관심 현황"
        action={data ? <Muted>스크랩한 {data.total}명 기준</Muted> : undefined}
      />
      <div style={{ marginTop: 16 }}>
        {loading ? null : !authed ? (
          <LockedPreview
            cta={
              <Link href={loginHref(`/contests/${challengeId}`)}>
                <Button as="span" tone="outline">
                  로그인하고 통계 보기
                </Button>
              </Link>
            }
          />
        ) : !data ? (
          <Muted>관심 현황을 불러오지 못했어요.</Muted>
        ) : !data.unlocked ? (
          <LockedPreview
            cta={
              <Link href="/my/interests">
                <Button as="span" tone="outline">
                  정보 입력하고 통계 보기
                </Button>
              </Link>
            }
          />
        ) : !data.stats || !hasAnyEntry(data.stats) ? (
          <Muted>아직 통계를 보여주기엔 스크랩이 적어요.</Muted>
        ) : (
          <StatGroups stats={data.stats} />
        )}
      </div>
    </Section>
  );
}

function StatGroups({ stats }: { stats: BookmarkStats }) {
  return (
    <GroupGrid>
      {GROUPS.map(({ key, title }) => {
        const entries = stats[key];
        if (entries.length === 0) return null;
        const max = entries[0]?.count ?? 1;
        return (
          <Group key={key}>
            <GroupTitle>{title}</GroupTitle>
            <ul>
              {entries.map((entry) => (
                <StatRow key={entry.label}>
                  <span className="stat-label">{entry.label}</span>
                  <BarTrack aria-hidden="true">
                    <BarFill style={{ width: `${Math.max((entry.count / max) * 100, 4)}%` }} />
                  </BarTrack>
                  <span className="stat-count">{entry.count}명</span>
                </StatRow>
              ))}
            </ul>
          </Group>
        );
      })}
    </GroupGrid>
  );
}

// 잠금 상태 — 실제 수치 대신 블러 처리한 플레이스홀더 막대 위에 안내와 CTA를 올린다.
function LockedPreview({ cta }: { cta: ReactNode }) {
  return (
    <LockedWrap>
      <BlurredPreview aria-hidden="true">
        {GROUPS.map((group) => (
          <div key={group.key} className="preview-group">
            <span className="preview-title" />
            <span className="preview-bar" style={{ width: '72%' }} />
            <span className="preview-bar" style={{ width: '46%' }} />
          </div>
        ))}
      </BlurredPreview>
      <Overlay>
        <OverlayTitle>이 공고를 스크랩한 사용자들이 궁금하다면?</OverlayTitle>
        <OverlayBody>
          내 정보를 입력하면 스크랩한 사용자들의
          <br />
          관심분야, 기술 스택 현황을 확인할 수 있어요!
        </OverlayBody>
        {cta}
      </Overlay>
    </LockedWrap>
  );
}

const Section = styled.section({ marginTop: 60 });

const GroupGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 24,
  [mobile]: { gridTemplateColumns: '1fr', gap: 20 },
});

const Group = styled.div({
  minWidth: 0,
  ul: { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, padding: 0 },
});

const GroupTitle = styled.h3({ ...textStyle.bodySmall, color: c.gray700, margin: 0 });

const StatRow = styled.li({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  listStyle: 'none',
  '.stat-label': {
    ...textStyle.caption,
    color: c.gray900,
    width: 96,
    flexShrink: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  '.stat-count': { ...textStyle.caption, color: c.gray500, flexShrink: 0 },
});

const BarTrack = styled.span({
  flex: 1,
  height: 8,
  borderRadius: 4,
  background: c.gray100,
  overflow: 'hidden',
});

const BarFill = styled.span({
  display: 'block',
  height: '100%',
  borderRadius: 4,
  background: c.primary,
});

const LockedWrap = styled.div({
  position: 'relative',
  borderRadius: 12,
  background: c.gray50,
  overflow: 'hidden',
  minHeight: 220,
});

const BlurredPreview = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 24,
  padding: 24,
  filter: 'blur(6px)',
  userSelect: 'none',
  [mobile]: { gridTemplateColumns: '1fr', gap: 20 },
  '.preview-group': { display: 'flex', flexDirection: 'column', gap: 10 },
  '.preview-title': { width: 64, height: 14, borderRadius: 4, background: c.gray200 },
  '.preview-bar': { height: 10, borderRadius: 5, background: c.gray200 },
});

const Overlay = styled.div({
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  textAlign: 'center',
  padding: 24,
  background: 'rgb(255 255 255 / 55%)',
  '& a': { marginTop: 4 },
});

const OverlayTitle = styled.p({ ...textStyle.body, fontWeight: 700, color: c.gray900, margin: 0 });

const OverlayBody = styled.p({
  ...textStyle.bodySmall,
  color: c.gray700,
  margin: 0,
  lineHeight: 1.6,
});
