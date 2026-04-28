'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Navbar from './Navbar';
import Footer from './Footer';
import PageLoader from './PageLoader';

export default function ShellWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const prevPathRef = useRef<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(true);
  const isAdmin = pathname?.startsWith('/admin');
  const isReporter = pathname?.startsWith('/reporter') || user?.role === 'reporter';
  const isLockedPage = pathname === '/pending-verification'
    || pathname === '/suspended'
    || pathname === '/verification-revoked';

  const isAuthPage = pathname?.startsWith('/auth') || pathname === '/complete-profile';

  useLayoutEffect(() => {
    if (!pathname) return;
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      setRouteLoading(true);
    }

    const releaseId = setTimeout(() => {
      setRouteLoading(false);
    }, 0);

    return () => clearTimeout(releaseId);
  }, [pathname]);

  if (isAdmin || isReporter || isLockedPage || isAuthPage) {
    return <>{children}</>;
  }

  return (
    <>
      <PageLoader visible={isLoading || routeLoading} />
      <Navbar />
      <main style={{ position: 'relative', zIndex: 1 }}>{children}</main>
      <Footer />
    </>
  );
}
