import type { Metadata } from 'next';
import { BizAdsPage } from '@/features/biz/components/BizAdsPage';

export const metadata: Metadata = {
  title: '현재 나의 광고',
};

export default async function BizAdDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BizAdsPage key={id} adId={id} />;
}
