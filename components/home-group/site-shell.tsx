'use client';

import { usePathname } from 'next/navigation';
import { CartProvider } from '@/components/cart-provider';
import { CartDrawer } from '@/components/cart-drawer';
import { AddToCartToast } from '@/components/add-to-cart-toast';
import { I18nProvider } from '@/components/i18n-provider';

export function SiteShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === '/questions' || path.startsWith('/questions/')) return children;
  return <I18nProvider>
    <CartProvider>
      {children}
      <CartDrawer />
      <AddToCartToast />
    </CartProvider>
  </I18nProvider>;
}
