import { generated } from '@semochal/api-client';
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { TeamExplorePage } from '@/components/teams/TeamExplorePage';
import {
  exploreTeamParams,
  initialTeamRegions,
  initialTeamRoles,
} from '@/components/contests/explore-queries';
import { pageMetadata, srOnlyStyle } from '@/lib/seo';
import { prefetchServerQueries } from '@/lib/server-api';

const metadata: Metadata = pageMetadata({
  title: '공모전 팀원 모집 - 함께할 팀원 구하기',
  description:
    '공모전·해커톤 팀원 모집글을 한눈에 확인하고 함께할 팀에 지원하세요. 기획·디자인·개발 등 역할별 공모전 팀원 구하기는 세모챌에서.',
  path: '/teams',
  keywords: ['공모전 팀원 구하기', '공모전 팀 빌딩', '해커톤 팀원'],
});

type Props = { searchParams: Promise<{ role?: string; region?: string }> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { role, region } = await searchParams;
  return role || region ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

// 팀 탐색은 비로그인도 볼 수 있다. 로그인은 모집글 상세의 "팀 신청하기"에서만 요구한다.
export default async function Page({ searchParams }: Props) {
  const { role, region } = await searchParams;
  // 첫 화면 모집글 목록이 서버 HTML에 담기도록 클라이언트 쿼리 캐시를 미리 채운다(크롤러용, 실패 시 클라이언트 조회).
  const params = exploreTeamParams({
    challengeId: '',
    roles: initialTeamRoles(role),
    regionLabels: initialTeamRegions(region),
    query: '',
  });
  const state = await prefetchServerQueries([
    {
      queryKey: generated.getListTeamsQueryKey(params),
      fetch: (signal) => generated.listTeams(params, { signal }),
    },
  ]);
  return (
    <HydrationBoundary state={state}>
      <h1 style={srOnlyStyle}>공모전 팀원 모집 - 함께할 팀원 구하기</h1>
      <TeamExplorePage
        key={`${role ?? ''}|${region ?? ''}`}
        initialRole={role}
        initialRegion={region}
      />
    </HydrationBoundary>
  );
}
