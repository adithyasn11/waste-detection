'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import styles from './Footer.module.css';

const productLinks = [
  { href: '/',          label: 'Home' },
  { href: '/about',     label: 'About' },
  { href: '/#features', label: 'Features' },
];

const appLinks = [
  { href: '/map',      label: 'Live Map' },
  { href: '/detect',   label: 'AI Detection' },
  { href: '/stats',    label: 'Statistics' },
  { href: '/hotspots', label: 'Hotspots' },
  { href: '/reports',  label: 'Reports' },
];

const accountLinks = [
  { href: '/auth/login',           label: 'Sign In' },
  { href: '/auth/signup',          label: 'Create Account' },
  { href: '/auth/forgot-password', label: 'Reset Password' },
];

export default function Footer() {
  const { user, isLoading } = useAuth();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.grid}>
          {/* Brand */}
          <div className={styles.brand}>
            <Link href="/" className={styles.brandLogo}>
              <span className={styles.brandIcon}>W</span>
              <span>Waste<span className={styles.brandAccent}>Vision</span></span>
              <span className={styles.brandBadge}>AI</span>
            </Link>
            <p className={styles.brandDesc}>
              AI-powered waste detection and community mapping for a cleaner planet.
            </p>
          </div>

          {/* Platform — always visible */}
          <FooterCol title="Platform" links={productLinks} />

          {/* Conditional column */}
          {!isLoading && (
            user
              ? <FooterCol title="App" links={appLinks} />
              : <FooterCol title="Account" links={accountLinks} />
          )}
        </div>

        {/* Bottom bar */}
        <div className={styles.bottom}>
          <div className={styles.statusRow}>
            <span className={styles.dot} />
            <span className={styles.statusText}>Open source · MIT License</span>
          </div>
          <span className={styles.copyright}>
            © {new Date().getFullYear()} WasteVision AI — Educational &amp; environmental research
          </span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className={styles.colTitle}>{title}</p>
      {links.map(({ href, label }) => (
        <Link key={href} href={href} className={styles.colLink}>
          {label}
        </Link>
      ))}
    </div>
  );
}
