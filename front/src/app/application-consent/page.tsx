import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '개인정보 제3자 제공 동의',
  description: '세모챌 챌린지 신청 시 개인정보 제3자 제공 동의 내용 안내입니다.',
  path: '/application-consent',
});

export default function Page() {
  return <LegalPage kind="application-consent" />;
}
