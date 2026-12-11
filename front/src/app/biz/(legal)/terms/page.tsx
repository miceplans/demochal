import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { LegalPageBody } from '@/components/my/pages/LegalPage';
import { isBzHostHeader } from '@/lib/biz';

export const metadata: Metadata = {
  title: '이용약관',
};

// bz 호스트는 광고 상품이 포함된 약관, biz 호스트는 광고 상품이 없는 약관을 보여 준다.
export default async function Page() {
  const isBz = isBzHostHeader((await headers()).get('host'));
  return <LegalPageBody kind={isBz ? 'terms-bz' : 'terms'} />;
}
