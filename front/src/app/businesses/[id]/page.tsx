import { generated } from '@semochal/api-client';
import type { Metadata } from 'next';
import { PublicBusinessProfilePage } from '@/components/businesses/PublicBusinessProfilePage';
import { pageMetadata } from '@/lib/seo';
import { configureServerApi } from '@/lib/server-api';

type Props = { params: Promise<{ id: string }> };

// 기관명을 title에 담아 기본 사이트 title(메인과 동일)로 나가지 않게 한다. 조회 실패 시 색인하지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  let name: string | null = null;
  if (configureServerApi()) {
    try {
      const res = await generated.getPublicBusiness(id, { signal: AbortSignal.timeout(2_000) });
      if (res.status === 200) name = res.data.name;
    } catch {
      name = null;
    }
  }
  if (!name) return { title: '기업 프로필', robots: { index: false, follow: true } };
  return pageMetadata({
    title: `${name} - 기업 프로필`,
    description: `${name}이(가) 세모챌에서 진행하는 공모전·챌린지와 기업 정보를 확인하세요.`,
    path: `/businesses/${id}`,
    keywords: [name],
  });
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PublicBusinessProfilePage businessId={id} />;
}
