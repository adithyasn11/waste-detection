'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Navbar.module.css';

// Public links — visible to all visitors
const publicLinks = [
  { href: '/map',       label: 'Map' },
  { href: '/hotspots',  label: 'Hotspots' },
  { href: '/reports',   label: 'Reports' },
  { href: '/stats',     label: 'Stats' },
  { href: '/about',     label: 'About' },
];

export default function Navbar() {
  const pathname = usePathname();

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
        </ul>

        {/* Right-side actions */}
        <div className={styles.actions}>
          {/* TODO Phase 5: Replace with <NotificationBell /> when auth is implemented */}

          {/* TODO Phase 2: Replace with auth-conditional avatar/logout when AuthContext exists */}
          <Link
            href="/submit"
            className={`${styles.link} ${pathname === '/submit' ? styles.active : ''}`}
            style={{ color: 'var(--col-accent)', fontWeight: 600 }}
          >
            + Report
          </Link>
          <Link
            href="/auth/login"
            className={`${styles.ctaBtn} ${pathname.startsWith('/auth') ? styles.active : ''}`}
          >
            Log In
          </Link>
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
