import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '이용약관',
  description: '세모챌 서비스 이용 조건과 회원·회사의 권리와 의무를 정한 이용약관입니다.',
  path: '/terms',
});
export default function Page() {
  return <LegalPage kind="terms" />;
}
