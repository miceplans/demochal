import { permanentRedirect } from 'next/navigation';

export type ContestSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** 예전 UUID 주소로 들어오면 순번 주소로 영구 이동(308)시킨다. 쿼리(utm 등)는 유지한다. */
export async function redirectToCanonical(
  id: string,
  key: string,
  searchParams: ContestSearchParams,
  suffix = '',
): Promise<void> {
  if (id === key) return;
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) query.append(name, item);
    }
  }
  const search = query.toString();
  permanentRedirect(`/contests/${key}${suffix}${search ? `?${search}` : ''}`);
}
