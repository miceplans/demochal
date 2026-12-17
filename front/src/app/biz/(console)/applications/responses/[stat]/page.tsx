import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  applicationStatTitle,
  findApplicationStat,
} from '@/features/biz/components/BizApplicationsPage.logic';
import { BizApplicationsResponsesPage } from '@/features/biz/components/BizApplicationsResponsesPage';

type Props = { params: Promise<{ stat: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const stat = findApplicationStat((await params).stat);
  return { title: stat ? `신청자 응답 · ${applicationStatTitle(stat)}` : '신청자 응답' };
}

export default async function BizApplicationsResponsesRoute({ params }: Props) {
  const { stat } = await params;
  if (!findApplicationStat(stat)) notFound();
  return <BizApplicationsResponsesPage key={stat} statKey={stat} />;
}
