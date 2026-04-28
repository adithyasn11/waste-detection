'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import styles from './Footer.module.css';

export default function Footer() {
  const { user, isLoading } = useAuth();
  const isLoggedIn = !isLoading && !!user;

  const publicLinks = [
    { label: 'About',    href: '/about' },
    { label: 'Features', href: '/features' },
    { label: 'Privacy',  href: '/privacy' },
  ];

  const authLinks = [
    { label: 'About',   href: '/about' },
    { label: 'Detect',  href: '/detect' },
    { label: 'Map',     href: '/map' },
    { label: 'Privacy', href: '/privacy' },
  ];

  const links = isLoggedIn ? authLinks : publicLinks;

  return (
    <footer className={styles.footer}>
      <div className={styles.frame}>
        <div className={styles.topLine} />
        <div className={styles.inner}>
          <div className={styles.brand}>
            <div className={styles.brandRow}>
              <span className={styles.brandDiamond} />
              <span className={styles.brandName}>
                Waste<span className={styles.brandAccent}>Vision</span>
              </span>
              <span className={styles.brandBadge}>AI</span>
            </div>
            <p className={styles.brandTagline}>Environmental Intelligence</p>
            <p className={styles.brandDesc}>
              AI-powered waste detection and environmental reporting for cleaner communities.
            </p>
          </div>

          <nav className={styles.links}>
            <span className={styles.linksLabel}>Navigate</span>
            <div className={styles.linksGrid}>
              {links.map(l => (
                <Link key={l.label} href={l.href} className={styles.link}>{l.label}</Link>
              ))}
            </div>
          </nav>

          <div className={styles.stack}>
            <span className={styles.linksLabel}>Platform</span>
            <div className={styles.chips}>
              <span className={styles.chip}>YOLOv8</span>
              <span className={styles.chip}>Next.js</span>
              <span className={styles.chip}>Supabase</span>
            </div>
            <p className={styles.stackText}>Making the world cleaner, one detection at a time.</p>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span className={styles.copy}>© {new Date().getFullYear()} WasteVision AI</span>
          <span className={styles.copyDim}>Built with purpose.</span>
        </div>
      </div>
    </footer>
  );
}
