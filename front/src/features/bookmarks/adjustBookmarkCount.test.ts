import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/common/Toast', () => ({ useToast: vi.fn() }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: vi.fn() }));
vi.mock('@/components/auth/RequireAuth', () => ({ useLoginRedirect: vi.fn() }));

const { adjustBookmarkCount } = await import('./useBookmarks');

describe('adjustBookmarkCount', () => {
  it('상세 응답의 하트 수를 고치고 0 아래로 내리지 않는다', () => {
    const detail = { status: 200, data: { id: 'a', bookmarkCount: 0 } };
    expect(adjustBookmarkCount(detail, 'a', 1)).toEqual({
      status: 200,
      data: { id: 'a', bookmarkCount: 1 },
    });
    expect(adjustBookmarkCount(detail, 'a', -1)).toEqual(detail);
  });

  it('목록 items·무한 스크롤 pages 안의 해당 챌린지만 바꾸고 나머지는 참조를 유지한다', () => {
    const other = { id: 'b', bookmarkCount: 4 };
    const list = { pages: [{ data: { items: [{ id: 'a', bookmarkCount: 2 }, other] } }] };
    const next = adjustBookmarkCount(list, 'a', 1) as typeof list;
    expect(next.pages[0]?.data.items[0]).toEqual({ id: 'a', bookmarkCount: 3 });
    expect(next.pages[0]?.data.items[1]).toBe(other);
    expect(adjustBookmarkCount(list, 'zzz', 1)).toBe(list);
  });
});
