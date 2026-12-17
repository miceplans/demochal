import { permanentRedirect } from 'next/navigation';

// 디자인 상품은 광고 상품으로 대체됐다 — 기존 주소는 광고 관리로 보낸다.
export default function BizDesignProductsRoute() {
  permanentRedirect('/biz/ads');
}
