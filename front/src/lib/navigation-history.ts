'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, type Dispatch, type SetStateAction } from 'react';

// 현재 문서(탭)에서 앱 내부 클라이언트 이동이 몇 번 있었는지 센다.
// 새로고침·외부 링크 진입 시 0부터 다시 세므로, 1보다 크면 router.back()으로 앱 안의 이전 화면에 돌아갈 수 있다.
// 같은 경로로 effect가 다시 돌아도(Strict Mode 등) 세지 않도록 직전 경로와 비교한다.
let visitedPages = 0;
let lastPathname: string | null = null;
// 링크로 이동해 온 직전 화면의 경로. 브라우저 뒤로/앞으로 이동 뒤에는 직전 기록을 알 수 없어 null이다.
let previousPathname: string | null = null;
// 현재 경로에 들어왔을 때의 기록 수. 같은 경로에서 쿼리만 바꿔 이동하면 늘어나므로, 직전 기록이 바뀐 것을 알 수 있다.
let arrivalHistoryLength = 0;

// 뒤로가기로 돌아왔을 때 이어 볼 주소별 스크롤 위치와 화면 상태(필터·페이지 등). 새로고침하면 사라진다.
const scrollPositions = new Map<string, number>();
const viewStates = new Map<string, unknown>();
// 뒤로/앞으로 이동했지만 아직 새 화면이 그려지지 않은 상태. 이동 직후의 스크롤 이벤트로 저장값이 덮이지 않게 한다.
let pendingPop: { href: string; top: number } | null = null;
// 뒤로/앞으로 이동해 온 주소. 사용자가 화면을 조작하면 비워, 이후 새로 여는 화면에는 이전 상태를 쓰지 않는다.
let restorableHref: string | null = null;
let stopScrollRestore: (() => void) | null = null;

// 늦게 도착한 목록·이미지로 높이가 바뀌는 동안 위치를 맞추는 최대 시간과, 높이가 안정됐다고 보는 시간(ms).
const RESTORE_TIMEOUT_MS = 5_000;
const RESTORE_SETTLE_MS = 500;
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

const currentHref = () => window.location.pathname + window.location.search;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const href = currentHref();
    restorableHref = href;
    previousPathname = null;
    stopScrollRestore?.();
    // 경로가 같으면(목록의 ?page= 이동 등) 화면이 유지되므로 브라우저 기본 복원에 맡긴다.
    pendingPop =
      window.location.pathname === lastPathname
        ? null
        : { href, top: scrollPositions.get(href) ?? 0 };
  });
  window.addEventListener(
    'scroll',
    () => {
      if (!pendingPop && !stopScrollRestore) scrollPositions.set(currentHref(), window.scrollY);
    },
    { passive: true },
  );
  for (const type of ['click', 'keydown'] as const) {
    window.addEventListener(type, () => (restorableHref = null), { capture: true });
  }
}

/** 목록이 다시 그려져 높이가 채워질 때까지 저장한 위치로 맞춘다. 사용자가 직접 움직이면 즉시 멈춘다. */
function restoreScroll(top: number) {
  const startedAt = performance.now();
  let settledSince = startedAt;
  let lastHeight = -1;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of USER_INPUT_EVENTS) window.removeEventListener(type, stop, true);
    stopScrollRestore = null;
  };
  const step = () => {
    const now = performance.now();
    const height = document.documentElement.scrollHeight;
    if (height !== lastHeight) {
      lastHeight = height;
      settledSince = now;
    }
    const reachable = height - window.innerHeight >= top;
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' });
    const settled = reachable && now - settledSince >= RESTORE_SETTLE_MS;
    if (settled || now - startedAt >= RESTORE_TIMEOUT_MS) stop();
    else frame = requestAnimationFrame(step);
  };
  for (const type of USER_INPUT_EVENTS) {
    window.addEventListener(type, stop, { capture: true, passive: true });
  }
  stopScrollRestore = stop;
  step();
}

export function NavigationTracker() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    if (pathname === lastPathname) return;
    const href = currentHref();
    const popped = pendingPop?.href === href ? pendingPop : null;
    pendingPop = null;
    previousPathname = popped ? null : lastPathname;
    lastPathname = pathname;
    arrivalHistoryLength = window.history.length;
    visitedPages += 1;
    stopScrollRestore?.();
    if (popped) restoreScroll(popped.top);
    // 링크로 새로 연 화면은 맨 위에서 시작한다. 예전에 같은 주소에서 보던 위치를 이어받지 않게 한다.
    else scrollPositions.set(href, 0);
  }, [pathname]);
  return null;
}

export function hasInAppHistory() {
  return visitedPages > 1;
}

/** 바로 앞 화면이 `path`면 true. 링크로 새로 여는 대신 router.back()으로 보던 상태 그대로 돌아갈 수 있다. */
export function cameFrom(path: string) {
  return previousPathname === path && window.history.length === arrivalHistoryLength;
}

/**
 * 뒤로가기로 돌아오면 떠나기 전 값으로 시작하는 useState. 링크로 새로 열면 `initial`로 시작한다.
 * 목록 화면의 필터·정렬·페이지처럼 돌아왔을 때 이어져야 하는 화면 상태에 쓴다.
 * @param name 앱 전체에서 겹치지 않는 이름(예: 'teams.roles')
 */
export function useViewState<T>(
  name: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window !== 'undefined' && restorableHref === currentHref()) {
      const key = `${restorableHref}#${name}`;
      if (viewStates.has(key)) return viewStates.get(key) as T;
    }
    return initial instanceof Function ? initial() : initial;
  });
  // 화면은 그대로인데 주소만 바뀌는 경우(?page= 제거 등)에도 현재 주소로 남도록 렌더마다 저장한다.
  useEffect(() => {
    viewStates.set(`${currentHref()}#${name}`, value);
  });
  return [value, setValue];
}

/** 저장해 둔 화면 상태를 지운다(로그아웃·계정 전환 시 다음 사용자에게 이어지지 않게). */
export function clearViewStates() {
  viewStates.clear();
  scrollPositions.clear();
}
