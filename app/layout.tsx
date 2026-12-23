import type { Metadata } from 'next';
import './globals.css';
import { SiteShell } from '@/components/home-group/site-shell';
export const metadata: Metadata = { title: 'Munich Ready | Travel & Festival Essentials Delivered to Your Hotel', description: 'Travel and festival essentials delivered directly to hotels in Munich. Choose a ready-made kit or build your own.', openGraph: { title: 'Munich Ready', description: 'Festival-day essentials delivered to your Munich hotel.', type: 'website' } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
			<html lang="en">
				<body>
					<SiteShell>{children}</SiteShell>
				</body>
			</html>
	);
}
