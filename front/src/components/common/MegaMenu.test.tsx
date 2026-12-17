import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@emotion/react';
import { skillCatalog } from '@/data/user-design';
import { theme } from '@/styles/theme';
import { UserShell } from './UserShell';

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: undefined }) }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/lib/useNotificationStream', () => ({ useNotificationStream: vi.fn() }));

const navLink = (name: string) => screen.getAllByRole('link', { name })[0]!;
const tab = (name: string) => screen.getByRole('tab', { name });

describe('헤더 탭 메뉴', () => {
  beforeEach(() => {
    render(
      <ThemeProvider theme={theme}>
        <UserShell footer={false} navigation={false}>
          <div />
        </UserShell>
      </ThemeProvider>,
    );
  });
  afterEach(cleanup);

  it.each([
    ['챌린지 탐색', '공모전 탐색'],
    ['팀 탐색', '팀 탐색'],
    ['팀원 찾기', '팀원 찾기'],
    ['대외활동', '공모전 탐색'],
  ])('%s에 호버하면 %s 탭이 열린다', (link, name) => {
    expect(screen.queryByRole('tablist')).toBeNull();
    fireEvent.mouseEnter(navLink(link));
    expect(tab(name).getAttribute('aria-selected')).toBe('true');
  });

  it('왼쪽 탭에 호버하면 내용이 바뀐다', () => {
    fireEvent.mouseEnter(navLink('팀 탐색'));
    fireEvent.mouseEnter(tab('AI 추천'));
    expect(screen.getByRole('link', { name: /나와 맞는 팀원/ }).getAttribute('href')).toBe(
      '/people/match',
    );
    fireEvent.mouseEnter(tab('공모전 탐색'));
    expect(screen.getByRole('link', { name: '대학생' }).getAttribute('href')).toBe(
      `/explore?target=${encodeURIComponent('대학생')}`,
    );
  });

  it('최근 본 공모전 탭은 비로그인이면 로그인 안내를 보여 준다', () => {
    fireEvent.mouseEnter(navLink('챌린지 탐색'));
    fireEvent.mouseEnter(tab('최근 본 공모전'));
    expect(screen.getByText('로그인하면 최근 본 공모전을 볼 수 있어요.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '로그인' })).toBeTruthy();
  });

  it('방향키로 탭을 옮기고 Escape로 닫는다', () => {
    fireEvent.mouseEnter(navLink('팀원 찾기'));
    fireEvent.keyDown(tab('팀원 찾기'), { key: 'ArrowDown' });
    expect(tab('최근 본 공모전').getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab('최근 본 공모전'), { key: 'ArrowDown' });
    expect(tab('AI 추천').getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tab('AI 추천'), { key: 'Escape' });
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('스킬 메뉴 항목은 팀원 찾기 필터의 스킬 목록에 있다', () => {
    fireEvent.mouseEnter(navLink('팀원 찾기'));
    const stacks = screen
      .getAllByRole('link')
      .map((a) => new URL(a.getAttribute('href')!, 'https://x').searchParams.get('stack'))
      .filter((x) => x !== null);
    expect(stacks.length).toBeGreaterThan(0);
    stacks.forEach((x) => expect(skillCatalog).toContain(x));
  });
});
