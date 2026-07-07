'use client';

import { usePathname } from 'next/navigation';
import AppShell from '@/components/AppShell';

const PUBLIC_PATHS = new Set(['/', '/forgot-password', '/reset-password']);

export default function ClientAppFrame({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (PUBLIC_PATHS.has(pathname)) {
    return <>{children}</>;
  }

  return <AppShell>{children}</AppShell>;
}
