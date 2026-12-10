import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContestDetailPage } from '@/components/contests/ContestDetailPage';
import { redirectToCanonical, type ContestSearchParams } from '../canonical-redirect';
import { loadChallenge } from '../load-challenge';

type Props = { params: Promise<{ id: string }>; searchParams: ContestSearchParams };

// 공모전 상세의 팀 탭이라 본문이 상세와 겹친다 — 상세(/contests/{id})를 canonical로 두고 이 URL은 색인하지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { challenge, ref, missing } = await loadChallenge(id);
  if (missing) notFound();
  return {
    title: challenge ? `${challenge.title} - 팀원 모집` : '공모전 팀원 모집',
    alternates: { canonical: `/contests/${ref?.key ?? id}` },
    robots: { index: false, follow: true },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { ref, missing } = await loadChallenge(id);
  if (missing) notFound();
  if (ref) await redirectToCanonical(id, ref.key, searchParams, '/teams');
  return <ContestDetailPage challengeId={ref?.id ?? id} teamTab />;
}
