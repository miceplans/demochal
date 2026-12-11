import { notFound } from 'next/navigation';

// 세모챌(일반 회원) 사이트는 광고·노출 상품을 운영하지 않는다. 광고 운영정책은 bz 호스트의
// /advertising(app/biz/(legal)/advertising)에만 있다.
export default function Page() {
  notFound();
}
