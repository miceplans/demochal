'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

// 현재 문서(탭)에서 앱 내부 클라이언트 이동이 몇 번 있었는지 센다.
// 새로고침·외부 링크 진입 시 0부터 다시 세므로, 1보다 크면 router.back()으로 앱 안의 이전 화면에 돌아갈 수 있다.
// 같은 경로로 effect가 다시 돌아도(Strict Mode 등) 세지 않도록 직전 경로와 비교한다.
let visitedPages = 0;
let lastPathname: string | null = null;

export function NavigationTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === lastPathname) return;
    lastPathname = pathname;
    visitedPages += 1;
  }, [pathname]);
  return null;
}

export function hasInAppHistory() {
  return visitedPages > 1;
}
