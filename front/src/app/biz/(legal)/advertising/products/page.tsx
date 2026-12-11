import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isBzHostHeader } from '@/lib/biz';
import { AdvertisingProductsPage } from './AdvertisingProductsPage';

// bz 호스트만 광고 상품 안내를 보여 준다. biz 호스트는 광고 상품이 없으므로 요금 안내로 보낸다.
async function isBzHost() {
  return isBzHostHeader((await headers()).get('host'));
}

export async function generateMetadata(): Promise<Metadata> {
  if (await isBzHost()) {
    return {
      title: '광고 상품 안내',
      description: 'SEMO.BIZ 광고 상품의 노출 위치, 제공 범위와 신청 절차를 안내합니다.',
    };
  }
  return { title: '요금 안내' };
}

export default async function Page() {
  if (!(await isBzHost())) redirect('/pricing');
  return <AdvertisingProductsPage />;
}
