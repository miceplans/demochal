'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ApiError, generated } from '@semochal/api-client';
import { useToast } from '@/components/common/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { useLoginRedirect } from '@/components/auth/RequireAuth';

type BookmarkSort = 'deadline' | 'latest' | 'popular';

/**
 * 캐시된 챌린지 응답(상세 · 목록 items · 배열 · 무한 스크롤 pages)에서 해당 챌린지의
 * bookmarkCount를 delta만큼 고친다. 상세를 다시 불러오면 조회수가 또 올라가므로
 * 토글 후 refetch 대신 캐시를 직접 맞춘다.
 */
export function adjustBookmarkCount(value: unknown, id: string, delta: number): unknown {
  if (Array.isArray(value)) {
    const mapped = value.map((item) => adjustBookmarkCount(item, id, delta));
    return mapped.some((item, index) => item !== value[index]) ? mapped : value;
  }
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  if (record.id === id && typeof record.bookmarkCount === 'number') {
    return { ...record, bookmarkCount: Math.max(0, record.bookmarkCount + delta) };
  }
  let changed = false;
  const next: Record<string, unknown> = { ...record };
  for (const key of ['data', 'items', 'pages'] as const) {
    if (!(key in record)) continue;
    const adjusted = adjustBookmarkCount(record[key], id, delta);
    if (adjusted !== record[key]) changed = true;
    next[key] = adjusted;
  }
  return changed ? next : value;
}

export function isBookmarkableId(id: string | undefined): id is string {
  return (
    !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  );
}

export function useBookmarks(sort?: BookmarkSort) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const redirectToLogin = useLoginRedirect();
  const bookmarks = generated.useListMyBookmarks(sort ? { sort } : undefined, {
    query: { enabled: auth.status === 'authenticated' },
  });
  const queryKey = generated.getListMyBookmarksQueryKey(sort ? { sort } : undefined);
  const toggle = generated.useToggleBookmark({
    mutation: {
      onMutate: async ({ id, data }) => {
        await queryClient.cancelQueries({ queryKey: ['/bookmarks'] });
        const previous = queryClient.getQueryData<typeof bookmarks.data>(queryKey);
        const current = previous?.data ?? [];
        const next = data.bookmarked
          ? [...current.filter((challenge) => challenge.id !== id), { id }]
          : current.filter((challenge) => challenge.id !== id);
        if (previous) queryClient.setQueryData(queryKey, { ...previous, data: next });
        return { previous };
      },
      onError: (error, _variables, context) => {
        if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
        if (error instanceof ApiError && error.status === 401) {
          redirectToLogin('action');
          return;
        }
        toast.error('북마크를 저장하지 못했어요', '잠시 후 다시 시도해주세요');
      },
      onSuccess: (response, { id, data }) => {
        // 하트 수: 서버가 상태를 바꾼 경우에만 캐시된 챌린지 응답들의 카운트를 ±1 한다.
        queryClient.setQueriesData(
          {
            predicate: (query) =>
              typeof query.queryKey[0] === 'string' && query.queryKey[0].startsWith('/challenges'),
          },
          (old: unknown) => adjustBookmarkCount(old, id, data.bookmarked ? 1 : -1),
        );
        toast.success(response.data.bookmarked ? '북마크에 저장했어요' : '북마크를 해제했어요');
      },
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: ['/bookmarks'] });
      },
    },
  });

  const toggleBookmark = (id: string | undefined) => {
    if (!isBookmarkableId(id) || auth.status === 'loading') return;
    if (auth.status !== 'authenticated') {
      // 세션 없음일 때만 비로그인으로 본다. 인증 조회 자체가 실패한 경우엔 로그인으로 보내지 않는다.
      if (auth.status === 'unauthenticated') {
        redirectToLogin('action');
      } else {
        toast.error('로그인 상태를 확인하지 못했어요', '잠시 후 다시 시도해주세요');
      }
      return;
    }
    // 현재 저장 여부를 모르는 상태(목록 로딩/실패)에선 토글 방향을 잘못 보낼 수 있어 막는다.
    if (!bookmarks.isSuccess) return;
    toggle.mutate({
      id,
      data: { bookmarked: !(bookmarks.data?.data ?? []).some((item) => item.id === id) },
    });
  };

  return {
    bookmarks: bookmarks.data?.data ?? [],
    // 비로그인이면 목록 쿼리가 비활성(영원히 pending)이라 인증 확인 중일 때만 로딩으로 본다.
    isPending:
      auth.status === 'loading' || (auth.status === 'authenticated' && bookmarks.isPending),
    isError: bookmarks.isError,
    isToggling: toggle.isPending,
    toggleBookmark,
  };
}
