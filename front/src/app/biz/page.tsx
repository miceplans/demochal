import { pageMetadata } from '@/lib/seo';
import { BizLanding } from '@/components/biz/BizLanding';

export const metadata = pageMetadata({
  title: '공모전 개최와 참가자 모집·접수 관리',
  description:
    'SEMO.BIZ에서 주최 기관은 공모전 공고를 등록하고 참가 신청을 관리할 수 있습니다. 행사 홍보와 운영 대행 서비스도 확인하세요.',
  path: process.env.BIZ_ORIGIN ? new URL('/', process.env.BIZ_ORIGIN).href : '/biz',
});

export default function BizPage() {
  return <BizLanding />;
}
