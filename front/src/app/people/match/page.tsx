import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { PeopleMatchPage } from '@/components/people/PeopleMatchPage';
import { RequireAuth } from '@/components/auth/RequireAuth';

// 로그인 전용 화면이라 색인하지 않는다.
export const metadata: Metadata = { ...noIndexMetadata, title: '나와 맞는 사람 찾기' };

export default function Page() {
  return (
    <RequireAuth>
      <PeopleMatchPage />
    </RequireAuth>
  );
}
