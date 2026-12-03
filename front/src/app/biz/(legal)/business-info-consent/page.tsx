import type { Metadata } from 'next';
import { LegalPageBody } from '@/components/my/pages/LegalPage';

export const metadata: Metadata = {
  title: '기관회원 정보 수집·이용 동의',
};

export default function Page() {
  return <LegalPageBody kind="business-info-consent" />;
}
