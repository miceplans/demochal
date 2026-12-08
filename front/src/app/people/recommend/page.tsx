import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { PeopleRecommendPage } from '@/components/people/PeopleRecommendPage';
import { RequireAuth } from '@/components/auth/RequireAuth';

// 로그인 전용 화면이라 색인하지 않는다.
export const metadata: Metadata = { ...noIndexMetadata, title: '팀원 추천' };

export default function Page() {
  return (
    <RequireAuth>
      <PeopleRecommendPage />
    </RequireAuth>
  );
}
