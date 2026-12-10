import { configureGeneratedApi } from '@semochal/api-client';
import {
  dehydrate,
  hashKey,
  QueryClient,
  type DehydratedState,
  type QueryKey,
} from '@tanstack/react-query';

// 서버 렌더링 전용. 서버에는 상대 경로('/api' 리라이트)가 통하지 않아 API 서버 주소로 직접 호출한다.
// 프로덕션에서 주소가 확정되지 않았으면 null을 반환해 서버 조회를 생략한다(개발만 localhost 폴백).
export function serverApiBaseUrl(): string | null {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const target = process.env.API_PROXY_TARGET ?? (apiUrl?.startsWith('http') ? apiUrl : undefined);
  if (target) return target.replace(/\/$/, '');
  return process.env.NODE_ENV === 'production' ? null : 'http://localhost:3001';
}

/** generated API를 서버 주소로 설정한다. 주소가 없으면 false — 호출 측은 조회를 생략한다. */
export function configureServerApi(): boolean {
  const baseUrl = serverApiBaseUrl();
  if (!baseUrl) return false;
  configureGeneratedApi({ baseUrl });
  return true;
}

// 크롤러용 선조회가 API 지연으로 페이지 응답을 붙잡지 않게 하는 상한. 넘기면 클라이언트가 다시 조회한다.
const PREFETCH_TIMEOUT_MS = 2_000;

type Envelope = { status: number; data: unknown };

export type ServerQuery = {
  queryKey: QueryKey;
  /** generated 함수 호출. signal을 넘겨 타임아웃 시 요청을 끊는다. */
  fetch: (signal: AbortSignal) => Promise<Envelope>;
};

/**
 * 공개 API 응답을 서버에서 미리 받아 HydrationBoundary용 상태로 만든다.
 * 크롤러(특히 JS 렌더링이 약한 네이버 Yeti)가 서버 HTML에서 본문·링크를 읽게 하려는 용도이며,
 * 실패한 항목은 비워 두고 기존처럼 클라이언트가 조회한다.
 * generated 엔벨로프의 headers(Headers 인스턴스)는 클라이언트 컴포넌트로 직렬화되지 않아 빼고 담는다.
 */
export async function prefetchServerQueries(
  queries: Array<ServerQuery | { queryKey: QueryKey; data: Envelope | null }>,
): Promise<DehydratedState> {
  const queryClient = new QueryClient();
  const canFetch = queries.some((query) => 'fetch' in query) ? configureServerApi() : false;
  await Promise.all(
    queries.map(async (query) => {
      let envelope: Envelope | null = null;
      if ('data' in query) {
        envelope = query.data;
      } else if (canFetch) {
        try {
          envelope = await query.fetch(AbortSignal.timeout(PREFETCH_TIMEOUT_MS));
        } catch {
          envelope = null;
        }
      }
      if (envelope?.status === 200) {
        queryClient.setQueryData(query.queryKey, { status: envelope.status, data: envelope.data });
      }
    }),
  );
  return dehydrate(queryClient);
}

/** 선조회에 성공했는데 목록이 비어 있는지. 조회 실패(데이터 없음)는 false다. */
export function isPrefetchedListEmpty(state: DehydratedState, queryKey: QueryKey): boolean {
  const hash = hashKey(queryKey);
  const envelope = state.queries.find((query) => query.queryHash === hash)?.state.data as
    { data?: { items?: unknown[] } } | undefined;
  return envelope?.data?.items?.length === 0;
}
