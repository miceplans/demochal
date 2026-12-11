import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { LegalPageBody } from '@/components/my/pages/LegalPage';
import { isBzHostHeader } from '@/lib/biz';

export const metadata: Metadata = {
  title: '환불 정책',
};

// bz 호스트는 광고·노출 상품 기준, biz 호스트는 디자인 제작(용역형) 상품 기준 환불 정책을 보여 준다.
export default async function Page() {
  const isBz = isBzHostHeader((await headers()).get('host'));
  return <LegalPageBody kind={isBz ? 'refund-policy-bz' : 'refund-policy'} />;
}
