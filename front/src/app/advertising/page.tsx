import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '광고 운영 정책',
  description: '세모챌에 게재되는 광고의 운영 기준과 심사 정책 안내입니다.',
  path: '/advertising',
});
export default function Page() {
  return <LegalPage kind="advertising-policy" />;
}
