import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { OfferDetailPage } from '@/components/people/OfferDetailPage';
import { RequireAuth } from '@/components/auth/RequireAuth';

// 로그인 전용 화면이라 색인하지 않는다.
export const metadata: Metadata = { ...noIndexMetadata, title: '제안 상세' };

export default function Page() {
  return (
    <RequireAuth>
      <OfferDetailPage />
    </RequireAuth>
  );
}
