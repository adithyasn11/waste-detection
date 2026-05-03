'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import styles from './Navbar.module.css';

// Links visible to ALL authenticated users (user + reporter + admin)
const commonLinks = [
  { href: '/map',       label: 'Map' },
  { href: '/detect',    label: 'AI Detect' },
  { href: '/cleanup',   label: 'Cleanups' },
  { href: '/campaigns', label: 'Campaigns' },
];

// Additional links visible only to reporters (and admin)
const reporterLinks = [
  { href: '/video-scan', label: 'Video Scan' },
  { href: '/hotspots',   label: 'Hotspots' },
  { href: '/reports',    label: 'Reports' },
  { href: '/stats',      label: 'Stats' },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);

  // Close menu on route change
  useEffect(() => {
    // setTimeout defers the setState out of the synchronous effect body
    const t = setTimeout(() => setMenuOpen(false), 0);
    return () => clearTimeout(t);
  }, [pathname]);

  // Lock body scroll when menu is open
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    router.replace('/');
  };

  const isActive = (href: string) =>
    href === '/' ? pathname === href : pathname.startsWith(href);

  const hideNavPaths = ['/auth/', '/complete-profile'];
  if (hideNavPaths.some(p => pathname.startsWith(p))) return null;

  // Pending reporters see the full nav but links are disabled
  const isPendingReporter = !!user && user.role === 'reporter' && !user.reporter_verified;

  return (
    <>
      <nav
        className={styles.nav}
        style={{
          background: scrolled ? 'rgba(9,8,10,0.96)' : 'transparent',
          backdropFilter: scrolled ? 'blur(12px)' : 'none',
          WebkitBackdropFilter: scrolled ? 'blur(12px)' : 'none',
          borderBottom: `1px solid ${scrolled ? 'var(--col-border)' : 'transparent'}`,
        }}
      >
        <div className={styles.inner}>
          {/* Logo — diamond + serif wordmark */}
          <Link href="/" className={styles.logo}>
            <img src="/logo.svg" alt="" className={styles.logoMark} aria-hidden="true" />
            <span className={styles.logoText}>
              Waste<span className={styles.logoAccent}>Vision</span>
            </span>
            <span className={styles.logoBadge}>AI</span>
          </Link>

          {/* Desktop nav links — role-based */}
          {!isLoading && user && (
            <ul className={styles.links}>
              {commonLinks.map(({ href, label }) => (
                <li key={href}>
                  {isPendingReporter ? (
                    <span className={`${styles.link} ${styles.disabledLink}`}>{label}</span>
                  ) : (
                    <Link href={href} className={`${styles.link} ${isActive(href) ? styles.active : ''}`}>
                      {label}
                    </Link>
                  )}
                </li>
              ))}
              {/* My Reports — visible to plain users only (reporters have it in their block below) */}
              {user.role === 'user' && (
                <li>
                  <Link href="/my-reports" className={`${styles.link} ${isActive('/my-reports') ? styles.active : ''}`}>
                    My Reports
                  </Link>
                </li>
              )}
              {(user.role === 'reporter' || user.role === 'admin') && (
                <>
                  {reporterLinks.map(({ href, label }) => (
                    <li key={href}>
                      {isPendingReporter ? (
                        <span className={`${styles.link} ${styles.disabledLink}`}>{label}</span>
                      ) : (
                        <Link href={href} className={`${styles.link} ${isActive(href) ? styles.active : ''}`}>
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                  <li>
                    {isPendingReporter ? (
                      <span className={`${styles.link} ${styles.reportLink} ${styles.disabledLink}`}>+ Report</span>
                    ) : (
                      <Link href="/submit" className={`${styles.link} ${styles.reportLink} ${isActive('/submit') ? styles.active : ''}`}>
                        + Report
                      </Link>
                    )}
                  </li>
                  <li>
                    {isPendingReporter ? (
                      <span className={`${styles.link} ${styles.disabledLink}`}>My Reports</span>
                    ) : (
                      <Link href="/my-reports" className={`${styles.link} ${isActive('/my-reports') ? styles.active : ''}`}>
                        My Reports
                      </Link>
                    )}
                  </li>
                </>
              )}
              {user.role === 'admin' && (
                <li>
                  <Link href="/admin" className={`${styles.link} ${styles.adminLink} ${isActive('/admin') ? styles.active : ''}`}>
                    Admin
                  </Link>
                </li>
              )}
            </ul>
          )}

          {/* Desktop right actions */}
          <div className={styles.actions}>
            {isLoading ? null : user ? (
              <>
                <span className={styles.userMeta}>
                  <span className={isPendingReporter ? styles.pendingRole : styles.userRole}>
                    {isPendingReporter ? 'PENDING' : user.role.toUpperCase()}
                  </span>
                  <span className={styles.userSep}>·</span>
                  <span className={styles.userName}>{user.full_name || user.email.split('@')[0]}</span>
                </span>
                <Link href="/profile" className={styles.avatarBtn} title="View profile">
                  {user.avatar_url ? (
                    <img src={user.avatar_url} alt="Profile" className={styles.avatarBtnImg} />
                  ) : (
                    <span className={styles.avatarBtnInitials}>
                      {user.full_name ? user.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase() : user.email[0].toUpperCase()}
                    </span>
                  )}
                </Link>
                <button onClick={handleLogout} className={styles.logoutBtn}>Logout</button>
              </>
            ) : (
              <>
                <Link href="/about"    className={`${styles.link} ${isActive('/about')    ? styles.active : ''}`}>About</Link>
                <Link href="/features" className={`${styles.link} ${isActive('/features') ? styles.active : ''}`}>Features</Link>
                <Link href="/privacy"  className={`${styles.link} ${isActive('/privacy')  ? styles.active : ''}`}>Privacy</Link>
                <Link href="/auth/login" className={`${styles.link} ${isActive('/auth/login') ? styles.active : ''}`}>Sign In</Link>
                <Link href="/auth/signup" className={`${styles.ctaBtn} ${isActive('/auth/signup') ? styles.active : ''}`}>Get Started</Link>
              </>
            )}
          </div>

          {/* Hamburger button — mobile only */}
          <button
            className={styles.hamburger}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            <span className={`${styles.hbar} ${menuOpen ? styles.hbar1Open : ''}`} />
            <span className={`${styles.hbar} ${menuOpen ? styles.hbarMidOpen : ''}`} />
            <span className={`${styles.hbar} ${menuOpen ? styles.hbar3Open : ''}`} />
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      <div className={`${styles.drawer} ${menuOpen ? styles.drawerOpen : ''}`} aria-hidden={!menuOpen}>
        <div className={styles.drawerInner}>
          {!isLoading && user ? (
            <>
              {/* User badge */}
              <div className={styles.drawerUser}>
                <Link href="/profile" className={styles.drawerAvatarBtn} onClick={() => setMenuOpen(false)}>
                  {user.avatar_url ? (
                    <img src={user.avatar_url} alt="Profile" className={styles.drawerAvatarImg} />
                  ) : (
                    <span className={styles.drawerAvatarInitials}>
                      {user.full_name ? user.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase() : user.email[0].toUpperCase()}
                    </span>
                  )}
                </Link>
                <div className={styles.drawerUserMeta}>
                  <span className={isPendingReporter ? styles.pendingRole : styles.userRole}>
                    {isPendingReporter ? 'PENDING' : user.role.toUpperCase()}
                  </span>
                  <span className={styles.drawerUserName}>{user.full_name || user.email.split('@')[0]}</span>
                </div>
                {!isPendingReporter && (
                  <div className={styles.drawerStatus}>
                    <span className={styles.dot} />
                    <span className={styles.statusText}>Live</span>
                  </div>
                )}
              </div>
              <Link href="/profile" className={`${styles.drawerLink} ${isActive('/profile') ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>
                Profile
              </Link>

              {/* Nav links — shown for all authenticated users, disabled for pending reporters */}
              {commonLinks.map(({ href, label }) => (
                isPendingReporter ? (
                  <span key={href} className={`${styles.drawerLink} ${styles.disabledLink}`}>{label}</span>
                ) : (
                  <Link key={href} href={href} className={`${styles.drawerLink} ${isActive(href) ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>
                    {label}
                  </Link>
                )
              ))}
              {user.role === 'user' && (
                <Link href="/my-reports" className={`${styles.drawerLink} ${isActive('/my-reports') ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>
                  My Reports
                </Link>
              )}
              {(user.role === 'reporter' || user.role === 'admin') && (
                <>
                  {reporterLinks.map(({ href, label }) => (
                    isPendingReporter ? (
                      <span key={href} className={`${styles.drawerLink} ${styles.disabledLink}`}>{label}</span>
                    ) : (
                      <Link key={href} href={href} className={`${styles.drawerLink} ${isActive(href) ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>
                        {label}
                      </Link>
                    )
                  ))}
                  {isPendingReporter ? (
                    <span className={`${styles.drawerLink} ${styles.disabledLink}`}>+ Report</span>
                  ) : (
                    <Link href="/submit" className={`${styles.drawerLink} ${isActive('/submit') ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>+ Report</Link>
                  )}
                  {isPendingReporter ? (
                    <span className={`${styles.drawerLink} ${styles.disabledLink}`}>My Reports</span>
                  ) : (
                    <Link href="/my-reports" className={`${styles.drawerLink} ${isActive('/my-reports') ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>My Reports</Link>
                  )}
                </>
              )}
              {user.role === 'admin' && (
                <Link href="/admin" className={`${styles.drawerLink} ${styles.drawerAdminLink} ${isActive('/admin') ? styles.drawerLinkActive : ''}`} onClick={() => setMenuOpen(false)}>Admin</Link>
              )}

              <div className={styles.drawerDivider} />
              <button onClick={handleLogout} className={styles.drawerLogout}>
                {isPendingReporter ? 'Sign Out' : 'Logout'}
              </button>
            </>
          ) : (
            <>
              <Link href="/about"    className={`${styles.drawerLink} ${isActive('/about')    ? styles.drawerLinkActive : ''}`}>About</Link>
              <Link href="/features" className={`${styles.drawerLink} ${isActive('/features') ? styles.drawerLinkActive : ''}`}>Features</Link>
              <Link href="/privacy"  className={`${styles.drawerLink} ${isActive('/privacy')  ? styles.drawerLinkActive : ''}`}>Privacy</Link>
              <div className={styles.drawerDivider} />
              <Link href="/auth/login" className={styles.drawerLink}>Sign In</Link>
              <Link href="/auth/signup" className={styles.drawerCta}>Get Started Free →</Link>
            </>
          )}
        </div>
      </div>

      {/* Backdrop */}
      {menuOpen && <div className={styles.backdrop} onClick={() => setMenuOpen(false)} />}
    </>
  );
}
