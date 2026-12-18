import { ThemeProvider } from '@emotion/react';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BookmarksPage } from './BookmarksPage';

const challenge = {
  id: '7d3f0a52-6f0e-4c1b-9a55-0d2f6f3f1a11',
  publicNo: 12,
  title: '북마크한 공모전',
  category: '디자인',
  endDate: '2999-12-31T00:00:00.000Z',
  viewCount: 34,
  bookmarkCount: 7,
  teamCount: 2,
};

vi.mock('@/components/common/UserShell', () => ({
  MyShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/features/bookmarks/useBookmarks', () => ({
  isBookmarkableId: () => true,
  useBookmarks: () => ({
    bookmarks: [challenge],
    isPending: false,
    isError: false,
    isToggling: false,
    toggleBookmark: vi.fn(),
  }),
}));

describe('BookmarksPage', () => {
  it('탐색 카드와 같이 조회수·하트 수·팀 모집 배지를 보여준다', () => {
    render(
      <ThemeProvider theme={theme}>
        <BookmarksPage />
      </ThemeProvider>,
    );

    expect(screen.getAllByLabelText('조회수 34회').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('하트 7개').length).toBeGreaterThan(0);
    expect(screen.getByText('팀 모집 2건')).toBeTruthy();
  });
});
