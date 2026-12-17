import { notFound } from 'next/navigation';

// 광고 상품은 기관회원 전용이라 세모챌(일반 회원) 사이트에는 없다. 광고 운영정책은 biz 호스트의
// /advertising(app/biz/(legal)/advertising)에만 있다.
export default function Page() {
  notFound();
}
