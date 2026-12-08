import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '개인정보 수집·이용 동의',
  description: '세모챌 회원가입 시 개인정보 수집·이용 동의 내용 안내입니다.',
  path: '/privacy-consent',
});

export default function Page() {
  return <LegalPage kind="privacy-consent" />;
}
