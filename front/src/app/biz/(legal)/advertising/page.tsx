import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { LegalPageBody } from '@/components/my/pages/LegalPage';
import { isBzHostHeader } from '@/lib/biz';

export const metadata: Metadata = {
  title: '광고 운영정책',
};

// 광고 상품은 bz 호스트에서만 판매한다 — biz 호스트에는 광고 운영정책이 없다.
export default async function Page() {
  if (!isBzHostHeader((await headers()).get('host'))) notFound();
  return <LegalPageBody kind="advertising-policy" />;
}
