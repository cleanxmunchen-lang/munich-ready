import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import { homeGroupEnabled } from '@/lib/home-group/enabled';
import { getSiteUrl } from '@/lib/site-url';
import { Dashboard } from '@/components/home-group/dashboard';

export const metadata = { title: 'Домашняя группа', robots: { index: false, follow: false } };

export default async function HomeGroup() {
  if (!homeGroupEnabled()) notFound();
  await requireAdmin();
  return <Dashboard url={getSiteUrl() + '/questions'} />;
}
