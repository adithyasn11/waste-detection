'use client';

import { usePathname } from 'next/navigation';
import Navbar from './Navbar';
import Footer from './Footer';

export default function ShellWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');
  const isReporter = pathname?.startsWith('/reporter');
  const isPendingVerification = pathname === '/pending-verification';

  if (isAdmin || isReporter || isPendingVerification) {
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
