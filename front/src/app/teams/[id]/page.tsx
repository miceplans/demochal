import { notFound } from 'next/navigation';
import { TeamDetailPage } from '@/components/teams/TeamDetailPage';
import { isUuid } from '@/lib/uuid';

type Props = { params: Promise<{ id: string }> };

// 형식이 틀린 ID는 200(soft 404) 대신 404로 응답한다. 형식이 맞는 ID는 비공개 공모전 팀처럼 로그인한 팀원만
// 볼 수 있는 경우가 있어 서버(비로그인)에서 404를 확정하지 않고 클라이언트 조회에 맡긴다(이 경로는 noindex).
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <TeamDetailPage />;
}
