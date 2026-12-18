import type { Metadata } from 'next';
import { findTheme } from '@/components/categories/challenge-themes';
import { PASS_RATE_HREF, parsePageParam } from '@/components/contests/explore-queries';
import { PassRatePage } from '@/components/contests/PassRatePage';
import { pageMetadata } from '@/lib/seo';

type SearchParams = Promise<{ theme?: string | string[]; page?: string | string[] }>;

// 분야·페이지 주소는 같은 목록의 일부라 대표 주소 하나로 모은다.
export const metadata: Metadata = pageMetadata({
  title: '합격 확률 높은 공모전 - 경쟁이 덜한 공모전 추천',
  description:
    '신청과 북마크가 적어 경쟁이 덜한 공모전을 모았습니다. 로그인하면 내 관심분야까지 반영해 도전하기 좋은 공모전부터 보여드려요.',
  path: PASS_RATE_HREF,
  keywords: ['합격 확률 높은 공모전', '경쟁률 낮은 공모전'],
});

// 순서가 로그인 사용자의 관심분야에 따라 달라져 목록은 서버에서 선조회하지 않는다(비로그인 순서가 캐시되지 않게).
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { theme, page } = await searchParams;
  return (
    <PassRatePage
      theme={typeof theme === 'string' ? findTheme(theme)?.slug : undefined}
      page={parsePageParam(page)}
    />
  );
}
