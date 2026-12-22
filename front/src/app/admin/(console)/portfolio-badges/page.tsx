import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminReviewScreen } from '@/components/admin/AdminReviewScreen';

export const metadata: Metadata = {
  title: '상장 인증 · 포트폴리오 뱃지',
};

export default function AdminPortfolioBadgesRoute() {
  return (
    <Suspense>
      <AdminReviewScreen />
    </Suspense>
  );
}
