import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '마케팅 정보 수신 동의',
  description: '세모챌 마케팅 정보 수신 동의 내용 안내입니다.',
  path: '/marketing-consent',
});

export default function Page() {
  return <LegalPage kind="marketing-consent" />;
}
