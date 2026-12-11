import type { Metadata } from 'next';
import { PricingPage } from './PricingPage';

export const metadata: Metadata = {
  title: '요금 안내',
  description: 'SEMO.BIZ 디자인 제작 상품 단가표와 운영대행 요율을 안내합니다.',
};

export default function Page() {
  return <PricingPage />;
}
