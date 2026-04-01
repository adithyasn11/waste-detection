'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from './Navbar.module.css';

// Public links — visible to all visitors
const publicLinks = [
  { href: '/map',      label: 'Map' },
  { href: '/hotspots', label: 'Hotspots' },
  { href: '/reports',  label: 'Reports' },
  { href: '/stats',    label: 'Stats' },
  { href: '/about',    label: 'About' },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.replace('/auth/login');
  };

  return (
    <nav className={styles.nav}>
      <div className={styles.inner}>
        {/* Logo */}
        <Link href="/" className={styles.logo}>
          <span className={styles.logoIcon}>⬡</span>
          <span className={styles.logoText}>
            Waste<span className={styles.logoAccent}>Vision</span>
          </span>
          <span className={styles.logoBadge}>AI</span>
        </Link>

        {/* Nav links */}
        <ul className={styles.links}>
          {publicLinks.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                className={`${styles.link} ${pathname === href ? styles.active : ''}`}
              >
                {label}
              </Link>
            </li>
          ))}

          {/* Reporter / Admin conditional links */}
          {user && (user.role === 'reporter' || user.role === 'admin') && (
            <>
              <li>
                <Link
                  href="/submit"
                  className={`${styles.link} ${pathname === '/submit' ? styles.active : ''}`}
                >
                  + Report
                </Link>
              </li>
              <li>
                <Link
                  href="/my-reports"
                  className={`${styles.link} ${pathname.startsWith('/my-reports') ? styles.active : ''}`}
                >
                  My Reports
                </Link>
              </li>
            </>
          )}
          {user && user.role === 'admin' && (
            <li>
              <Link
                href="/admin"
                className={`${styles.link} ${pathname.startsWith('/admin') ? styles.active : ''}`}
                style={{ color: 'var(--col-primary)' }}
              >
                Admin
              </Link>
            </li>
          )}
        </ul>

        {/* Right-side auth actions */}
        <div className={styles.actions}>
          {isLoading ? null : user ? (
            <>
              <span style={{ color: 'var(--col-text-muted)', fontSize: '0.8rem' }}>
                {user.role.toUpperCase()} · {user.full_name || user.email.split('@')[0]}
              </span>
              <button
                onClick={handleLogout}
                className={styles.ctaBtn}
                style={{ background: 'transparent', border: '1px solid var(--col-border)', cursor: 'pointer', color: 'var(--col-text-muted)' }}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/signup"
                className={`${styles.link} ${pathname === '/auth/signup' ? styles.active : ''}`}
              >
                Sign Up
              </Link>
              <Link
                href="/auth/login"
                className={`${styles.ctaBtn} ${pathname.startsWith('/auth') ? styles.active : ''}`}
              >
                Log In
              </Link>
            </>
          )}
        </div>

        {/* API status indicator */}
        <div className={styles.status}>
          <span className={styles.dot} />
          <span className={styles.statusText}>API Live</span>
        </div>
      </div>
    </nav>
  );
}
