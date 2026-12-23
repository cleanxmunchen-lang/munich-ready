import { notFound, redirect } from 'next/navigation';
import { getAdminAuthStatus } from '@/lib/admin-auth';
import { getSiteUrl } from '@/lib/site-url';
import { homeGroupEnabled } from '@/lib/home-group/enabled';
import { Display } from '@/components/home-group/display';

export default async function Presentation({ searchParams }: { searchParams: Promise<{ tv?: string }> }) {
  if (!homeGroupEnabled()) notFound();
  // TV links open an empty shell. The fragment never reaches the page request.
  const tv = (await searchParams).tv === '1';
  if (!tv && await getAdminAuthStatus() !== 'authenticated') redirect('/admin/login');
  return <Display tv={tv} url={getSiteUrl() + '/questions'} />;
}
