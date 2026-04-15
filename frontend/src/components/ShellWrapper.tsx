'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Navbar from './Navbar';
import Footer from './Footer';

export default function ShellWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = pathname?.startsWith('/admin');
  const isReporter = pathname?.startsWith('/reporter') || user?.role === 'reporter';
  const isLockedPage = pathname === '/pending-verification'
    || pathname === '/suspended'
    || pathname === '/verification-revoked';

  if (isAdmin || isReporter || isLockedPage) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      <main style={{ position: 'relative', zIndex: 1 }}>{children}</main>
      <Footer />
    </>
  );
}
