import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ContestDetailPage } from '@/components/contests/ContestDetailPage';
import { loadChallenge } from '../load-challenge';

type Props = { params: Promise<{ id: string }> };

// 공모전 상세의 팀 탭이라 본문이 상세와 겹친다 — 상세(/contests/{id})를 canonical로 두고 이 URL은 색인하지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { challenge, missing } = await loadChallenge(id);
  if (missing) notFound();
  return {
    title: challenge ? `${challenge.title} - 팀원 모집` : '공모전 팀원 모집',
    alternates: { canonical: `/contests/${id}` },
    robots: { index: false, follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if ((await loadChallenge(id)).missing) notFound();
  return <ContestDetailPage challengeId={id} teamTab />;
}
