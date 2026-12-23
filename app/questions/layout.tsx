import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { homeGroupEnabled } from '@/lib/home-group/enabled';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { absolute: 'Без имени. Домашняя группа' },
  description: 'О Боге. О вере. О жизни.',
  openGraph: null,
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default function QuestionsLayout({ children }: { children: React.ReactNode }) {
  if (!homeGroupEnabled()) notFound();
  return <div lang="ru">{children}</div>;
}
