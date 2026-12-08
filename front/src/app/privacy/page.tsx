import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '개인정보처리방침',
  description:
    '세모챌 서비스의 개인정보 수집·이용 목적, 보관 기간, 이용자 권리 등 개인정보처리방침 안내입니다.',
  path: '/privacy',
});
export default function Page() {
  return <LegalPage kind="privacy" />;
}
