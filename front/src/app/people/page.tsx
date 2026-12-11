import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { PeoplePage } from '@/components/people/PeoplePage';
import { RequireAuth } from '@/components/auth/RequireAuth';

// 로그인 전용 화면이라 색인하지 않는다.
export const metadata: Metadata = { ...noIndexMetadata, title: '팀원 찾기' };

type SearchParams = Promise<{ position?: string; region?: string; stack?: string }>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { position, region, stack } = await searchParams;
  return (
    <RequireAuth>
      <PeoplePage
        key={`${position ?? ''}|${region ?? ''}|${stack ?? ''}`}
        initialPosition={position}
        initialRegion={region}
        initialStack={stack}
      />
    </RequireAuth>
  );
}
