'use client';
import Image from 'next/image';
import Link from 'next/link';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { generated } from '@semochal/api-client';
import { UserShell } from '@/components/common/UserShell';
import { Shimmer, SkeletonStatus } from '@/components/common/Skeleton';
import { EmptyState, Heading } from '@/components/common/Primitives';
import { ChallengeSearch } from '@/components/contests/ChallengeSearch';
import {
  CheckFilter,
  ChipFilter,
  FilterGroup,
  toggleValue,
} from '@/components/contests/ExploreFilters';
import {
  exploreTeamParams,
  initialTeamRegions,
  initialTeamRoles,
} from '@/components/contests/explore-queries';
import { Dropdown } from '@/components/ui/Dropdown';
import { regionGroups, roles } from '@/data/user-design';
import { useViewState } from '@/lib/navigation-history';
import { useUserStore } from '@/stores/useUserStore';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { TeamCard, TeamGrid } from './TeamCard';
import { toTeamCard } from './team-model';

const MOBILE_FILTER_MAX_WIDTH = 110;

export function TeamExplorePage({
  initialRole,
  initialRegion,
}: {
  initialRole?: string;
  initialRegion?: string;
}) {
  const query = useUserStore((s) => s.query);
  const [challengeId, setChallengeId] = useViewState('teams.challenge', '');
  const [teamRoles, setTeamRoles] = useViewState<string[]>('teams.roles', () =>
    initialTeamRoles(initialRole),
  );
  const [regionLabels, setRegionLabels] = useViewState<string[]>('teams.regions', () =>
    initialTeamRegions(initialRegion),
  );
  const teamsQuery = generated.useListTeams(
    exploreTeamParams({ challengeId, roles: teamRoles, regionLabels, query }),
  );
  const teamCards = (teamsQuery.data?.data ?? []).map(toTeamCard);
  return (
    <UserShell>
      <Layout>
        <Sidebar>
          <Heading>필터</Heading>
          <FilterGroup title="챌린지">
            <ChallengeSearch value={challengeId} onChange={setChallengeId} />
          </FilterGroup>
          <FilterGroup title="필요 역할">
            <ChipFilter
              ariaLabel="필요 역할"
              options={roles}
              selected={teamRoles}
              onToggle={(value) => setTeamRoles((list) => toggleValue(list, value))}
            />
          </FilterGroup>
          <FilterGroup title="지역">
            <CheckFilter
              options={regionGroups.map((group) => group.label)}
              selected={regionLabels}
              onToggle={(value) => setRegionLabels((list) => toggleValue(list, value))}
              rows={4}
              columnGap={40}
            />
          </FilterGroup>
        </Sidebar>
        <Results>
          <MobileFilters>
            <ChallengeSearch fullWidth value={challengeId} onChange={setChallengeId} />
            {[
              {
                label: '필요역할',
                value: teamRoles[0] ?? '',
                onChange: (value: string) => setTeamRoles(value ? [value] : []),
                options: roles.map((x) => ({ value: x, label: x })),
              },
              {
                label: '지역',
                value: regionLabels[0] ?? '',
                onChange: (value: string) => setRegionLabels(value ? [value] : []),
                options: regionGroups.map((group) => ({
                  value: group.label,
                  label: group.label,
                })),
              },
            ].map((filter) => (
              <Dropdown
                key={filter.label}
                aria-label={filter.label}
                size="S"
                width="auto"
                style={{ maxWidth: MOBILE_FILTER_MAX_WIDTH }}
                value={filter.value}
                onChange={filter.onChange}
                options={[{ value: '', label: filter.label }, ...filter.options]}
              />
            ))}
          </MobileFilters>
          <TopBar>
            <CreateLink href="/teams/new">
              <Image src="/assets/icons/figma-create-plus.svg" alt="" width={14} height={14} />
              모집글 작성
            </CreateLink>
          </TopBar>
          {teamsQuery.isPending ? (
            <SkeletonStatus role="status" aria-label="팀 모집글을 불러오는 중입니다">
              <TeamSkeletonGrid />
            </SkeletonStatus>
          ) : (
            <>
              <TeamGridReveal>
                {teamCards.map((team) => (
                  <TeamCard key={team.id} team={team} />
                ))}
              </TeamGridReveal>
              {teamsQuery.isSuccess && teamCards.length === 0 && <EmptyState />}
            </>
          )}
        </Results>
      </Layout>
    </UserShell>
  );
}

function TeamSkeletonGrid() {
  return (
    <TeamGrid aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <TeamSkeletonCard key={index} data-skeleton-card>
          <Shimmer className="poster" />
          <div className="body">
            <Shimmer className="title" />
            <div className="roles">
              <Shimmer />
              <Shimmer />
            </div>
            <div className="footer">
              <Shimmer />
              <Shimmer />
            </div>
          </div>
        </TeamSkeletonCard>
      ))}
    </TeamGrid>
  );
}

const Layout = styled.div({
  display: 'grid',
  gridTemplateColumns: '260px minmax(0, 1fr)',
  [mobile]: { display: 'block' },
});
// 필터·페이지 변경으로 목록이 다시 그려질 때 카드가 순차적으로 떠오른다.
// 지연은 앞 6개만 계단식으로 주고 이후 카드는 상한(180ms)에 묶어 긴 목록이 늦어지지 않게 한다.
const riseIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;
const staggerIn = {
  '& > *': { animation: `${riseIn} 0.28s ease both` },
  '& > *:nth-child(2)': { animationDelay: '30ms' },
  '& > *:nth-child(3)': { animationDelay: '60ms' },
  '& > *:nth-child(4)': { animationDelay: '90ms' },
  '& > *:nth-child(5)': { animationDelay: '120ms' },
  '& > *:nth-child(6)': { animationDelay: '150ms' },
  '& > *:nth-child(n+7)': { animationDelay: '180ms' },
  '@media (prefers-reduced-motion: reduce)': { '& > *': { animation: 'none' } },
};
const TeamGridReveal = styled(TeamGrid)(staggerIn);
const Sidebar = styled.aside({
  padding: '24px 20px',
  background: c.gray50,
  borderRight: `0.5px solid ${c.gray100}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 40,
  '& h2': { ...textStyle.h1, lineHeight: 'normal' },
  [mobile]: { display: 'none' },
});
const TopBar = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 12,
  marginBottom: 20,
});
const CreateLink = styled(Link)({
  marginLeft: 'auto',
  ...textStyle.subtitle,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '8px 16px',
  borderRadius: 8,
  background: c.primary,
  color: c.white,
});
// Figma RightContent 패딩: 24/32.
const Results = styled.div({
  boxSizing: 'border-box',
  padding: '24px 32px 100px',
  minWidth: 0,
  minHeight: 900,
  [mobile]: { padding: '24px 16px', minHeight: 0 },
});
const MobileFilters = styled.div({
  display: 'none',
  [mobile]: {
    display: 'flex',
    gap: 8,
    marginBottom: 20,
    flexWrap: 'wrap',
  },
});

const TeamSkeletonCard = styled.article({
  background: c.white,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 12,
  overflow: 'hidden',
  minWidth: 0,
  '.poster': { height: 135, borderRadius: 0 },
  '.body': { padding: 16, display: 'flex', flexDirection: 'column', gap: 10 },
  '.title': { width: '62%', height: 20 },
  '.roles, .footer': { display: 'flex', justifyContent: 'space-between', gap: 8 },
  '.roles > div': { width: 56 },
  '.footer > div:first-of-type': { width: '38%' },
  '.footer > div:last-of-type': { width: 76 },
  [mobile]: {
    border: '0.5px solid #f0f1f3',
    borderRadius: 14,
    '.poster': { display: 'none' },
    '.body': { padding: 14, gap: 10 },
  },
});
