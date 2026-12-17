import { permanentRedirect } from 'next/navigation';

// 디자인 상품 요금 안내는 광고 상품 안내로 대체됐다 — 기존 주소는 상품 설명으로 보낸다.
export default function Page() {
  permanentRedirect('/biz/advertising/products');
}
