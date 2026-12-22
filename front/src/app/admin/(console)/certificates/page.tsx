import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_PATH_PREFIX, isAdminHostHeader } from '@/lib/admin';

export default async function AdminCertificatesRoute() {
  const base = isAdminHostHeader((await headers()).get('host')) ? '' : ADMIN_PATH_PREFIX;
  redirect(`${base}/portfolio-badges`);
}
