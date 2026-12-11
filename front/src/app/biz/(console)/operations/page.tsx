import type { Metadata } from 'next';
import { WeDidSection } from '@/components/biz/WeDidPosters';
import { BizOperationsPage } from '@/features/biz/components/BizOperationsPage';

export const metadata: Metadata = {
  title: '챌린지 대행 문의',
};

export default function BizOperationsRoute() {
  return (
    <>
      <BizOperationsPage />
      <WeDidSection />
    </>
  );
}
