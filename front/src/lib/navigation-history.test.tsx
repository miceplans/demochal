import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameFrom, clearViewStates, NavigationTracker, useViewState } from './navigation-history';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

function List() {
  const [filter, setFilter] = useViewState('test.filter', '전체');
  return <button onClick={() => setFilter('디자인')}>{filter}</button>;
}
const App = () => (
  <>
    <NavigationTracker />
    {pathname === '/list' ? <List /> : <p>상세</p>}
  </>
);

let view: ReturnType<typeof render>;
const scrollTo = vi.fn();
const setScroll = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
};
const push = (path: string) => {
  window.history.pushState(null, '', path);
  pathname = path;
  view.rerender(<App />);
};
// jsdom의 history.back()은 비동기라, 주소를 바꾸고 popstate를 직접 보낸다.
const pop = (path: string) => {
  window.history.replaceState(null, '', path);
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
  setScroll(0); // 새 화면이 그려지기 전 브라우저가 위치를 잘라도 저장값은 유지돼야 한다.
  pathname = path;
  view.rerender(<App />);
};

beforeEach(() => {
  clearViewStates();
  scrollTo.mockReset();
  vi.stubGlobal('scrollTo', scrollTo);
  pathname = '/';
  window.history.replaceState(null, '', '/');
  view = render(<App />);
  push('/list');
});
afterEach(() => {
  fireEvent.pointerDown(window); // 진행 중인 복원을 멈춘다.
  cleanup();
  vi.unstubAllGlobals();
});

describe('뒤로가기 상태 유지', () => {
  it('뒤로가기로 돌아오면 필터와 스크롤 위치를 되살린다', () => {
    fireEvent.click(screen.getByRole('button'));
    setScroll(1200);
    push('/detail');
    pop('/list');
    expect(screen.getByRole('button').textContent).toBe('디자인');
    expect(scrollTo).toHaveBeenCalledWith({ top: 1200, behavior: 'instant' });
  });

  it('링크로 새로 열면 처음 상태로 시작한다', () => {
    fireEvent.click(screen.getByRole('button'));
    setScroll(1200);
    push('/detail');
    push('/list');
    expect(screen.getByRole('button').textContent).toBe('전체');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('돌아온 뒤 사용자가 조작하면 위치 복원을 멈춘다', async () => {
    setScroll(1200);
    push('/detail');
    pop('/list');
    fireEvent.wheel(window);
    scrollTo.mockClear();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('링크로 이동해 온 직전 화면만 cameFrom으로 알려준다', () => {
    push('/detail');
    expect(cameFrom('/list')).toBe(true);
    pop('/list');
    expect(cameFrom('/detail')).toBe(false);
  });

  it('같은 경로에서 쿼리만 바꿔 이동하면 직전 화면으로 보지 않는다', () => {
    push('/detail');
    window.history.pushState(null, '', '/detail?tab=2');
    view.rerender(<App />);
    expect(cameFrom('/list')).toBe(false);
  });

  it('뒤로가기로 같은 경로에 돌아오면 직전 화면으로 보지 않는다', () => {
    push('/detail');
    window.history.replaceState(null, '', '/detail?tab=1');
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
    expect(cameFrom('/list')).toBe(false);
  });
});
