// 페이지네이션에 한 번에 보여줄 페이지 번호 목록을 계산한다.
// 전체 페이지 수가 maxVisible 이하면 전체를, 넘으면 현재 페이지를 중심에 둔 창을 반환한다.
// 창은 1과 totalPages 양끝에서 잘린다 — 끝 페이지로 갈수록 창이 안쪽으로 민다.
export function pageWindow(page: number, totalPages: number, maxVisible = 10): number[] {
  if (totalPages <= 0) return [];
  if (totalPages <= maxVisible) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const current = Math.min(Math.max(1, page), totalPages);
  const start = Math.max(
    1,
    Math.min(current - Math.floor(maxVisible / 2), totalPages - maxVisible + 1),
  );
  return Array.from({ length: maxVisible }, (_, i) => start + i);
}
