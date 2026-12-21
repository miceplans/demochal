import type { Metadata } from 'next';
import { AdminEmailsScreen } from '@/components/admin/AdminEmailsScreen';

export const metadata: Metadata = { title: '메일함' };

export default async function AdminEmailsRoute({
  searchParams,
}: {
  searchParams: Promise<{ mailbox?: string }>;
}) {
  const { mailbox } = await searchParams;
  return <AdminEmailsScreen initialMailbox={mailbox === 'promotion' ? 'promotion' : 'support'} />;
}
