import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { PeoplePage } from '@/components/people/PeoplePage';
import { RequireAuth } from '@/components/auth/RequireAuth';

// 로그인 전용 화면이라 색인하지 않는다.
export const metadata: Metadata = { ...noIndexMetadata, title: '팀원 찾기' };

export default function Page() {
  return (
    <RequireAuth>
      <PeoplePage />
    </RequireAuth>
  );
}
