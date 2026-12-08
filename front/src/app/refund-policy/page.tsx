import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '환불 정책',
  description: '세모챌 챌린지 참가비와 유료 서비스의 결제 취소·환불 기준 안내입니다.',
  path: '/refund-policy',
});

export default function Page() {
  return <LegalPage kind="refund-policy" />;
}
