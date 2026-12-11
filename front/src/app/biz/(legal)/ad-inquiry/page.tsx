import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { isBzHostHeader } from '@/lib/biz';
import { AdInquiryPage } from './AdInquiryPage';

export const metadata: Metadata = {
  title: '광고 문의',
  description: '세모챌 광고 게재 문의 전화번호와 광고비 입금 계좌를 안내합니다.',
};

// 광고 상품은 bz 호스트에서만 판매한다.
export default async function Page() {
  if (!isBzHostHeader((await headers()).get('host'))) notFound();
  return <AdInquiryPage />;
}
