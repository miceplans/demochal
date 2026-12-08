import type { Metadata } from 'next';
import { LegalPage } from '@/components/my/pages/LegalPage';
import { legalPageMetadata } from '@/lib/seo';

export const metadata: Metadata = legalPageMetadata({
  title: '청소년 보호 정책',
  description: '세모챌의 청소년 유해정보 차단과 보호를 위한 청소년 보호 정책 안내입니다.',
  path: '/youth',
});
export default function Page() {
  return <LegalPage kind="youth-protection" />;
}
