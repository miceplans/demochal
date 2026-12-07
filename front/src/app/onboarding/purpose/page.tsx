import { redirect } from 'next/navigation';

// 참여 목적·도전 선택은 관심 분야 화면에 합쳐졌다(Figma 온보딩 페이지). 이전 경로는 그 화면으로 보낸다.
export default function Page() {
  redirect('/onboarding/interests');
}
