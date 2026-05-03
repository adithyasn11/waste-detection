'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import PageLoader from '@/components/PageLoader';
import styles from './reporter.module.css';

const navSections = [
  {
    label: 'Field Work',
    items: [
      {
        href: '/reporter/submit',
        label: 'Submit Report',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="18" x2="12" y2="12" />
            <line x1="9" y1="15" x2="15" y2="15" />
          </svg>
        ),
      },
      {
        href: '/reporter/video-scan',
        label: 'Video Scan',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
        ),
      },
      {
        href: '/reporter/my-reports',
        label: 'My Reports',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
          </svg>
        ),
      },
      {
        href: '/reporter/user-reports',
        label: 'User Reports',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 00-3-3.87" />
            <path d="M16 3.13a4 4 0 010 7.75" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      {
        href: '/reporter/hotspots',
        label: 'Hotspot Analysis',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
        ),
      },
      {
        href: '/reporter/watch-zones',
        label: 'Watch Zones',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ),
      },
      {
        href: '/reporter/map',
        label: 'Live Map',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Activity',
    items: [
      {
        href: '/reporter/cleanup',
        label: 'Cleanup Jobs',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 11 12 14 22 4" />
            <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
          </svg>
        ),
      },
      {
        href: '/reporter/campaigns',
        label: 'Campaigns',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
          </svg>
        ),
      },
      {
        href: '/reporter/impact',
        label: 'My Impact',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
            <polyline points="17 6 23 6 23 12" />
          </svg>
        ),
      },
      {
        href: '/reporter/notifications',
        label: 'Notifications',

        icon: (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 01-3.46 0" />
          </svg>
        ),
      },
    ],
  },
];

export default function ReporterLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();
  const [authorized, setAuthorized] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/auth/login');
      } else if (user.role !== 'reporter') {
        router.replace(user.role === 'admin' ? '/admin' : '/map');
      } else if (!user.reporter_verified) {
        // Unverified reporters must stay on the pending page
        router.replace('/pending-verification');
      } else {
        setAuthorized(true);
      }
    }
  }, [user, isLoading, router]);

  useEffect(() => { setDrawerOpen(false); }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawerOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    router.replace('/auth/login');
  }

  if (isLoading || !authorized) {
    return <PageLoader visible={true} />;
  }

  const initials = user?.full_name
    ? user.full_name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : user?.email?.[0]?.toUpperCase() ?? 'R';

  const SidebarContents = () => (
    <>
      <div className={styles.sidebarBrand}>
        <div className={styles.brandIcon}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
            <path d="M10 11v6M14 11v6" />
          </svg>
        </div>
        <div>
          <div className={styles.brandName}>WasteVision</div>
          <div className={styles.brandRole}>Reporter Portal</div>
        </div>
      </div>
      <nav className={styles.sidebarNav}>
        {navSections.map((section) => (
          <div key={section.label} className={styles.navSection}>
            <div className={styles.navSectionLabel}>{section.label}</div>
            {section.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navItem} ${active ? styles.navItemActive : ''}`}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.navIcon}>{item.icon}</span>
                  <span className={styles.navLabel}>{item.label}</span>
                  {active && <span className={styles.navActivePip} />}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className={styles.sidebarFooter}>
        <Link href="/profile" className={`${styles.profileLink} ${pathname === '/profile' ? styles.profileLinkActive : ''}`} onClick={() => setDrawerOpen(false)}>
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="Profile" className={styles.profileLinkImg} />
          ) : (
            <div className={styles.userAvatar}>{initials}</div>
          )}
          <div className={styles.userInfo}>
            <div className={styles.userName}>{user?.full_name || user?.email?.split('@')[0]}</div>
            <div className={styles.userEmail}>View Profile</div>
          </div>
        </Link>
        <div className={styles.userRow}>
          <div className={styles.userRowInner}>
            <div className={styles.userEmail} style={{ flex: 1, minWidth: 0 }}>{user?.email}</div>
          </div>
          <button className={styles.logoutBtn} onClick={handleLogout} disabled={loggingOut} title="Sign out">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className={styles.shell}>
      {/* ── Mobile top bar ── */}
      <div className={styles.mobileTopBar}>
        <button
          className={styles.mobileMenuBtn}
          onClick={() => setDrawerOpen((o) => !o)}
          aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
        >
          <span className={`${styles.mbar} ${drawerOpen ? styles.mbar1Open : ''}`} />
          <span className={`${styles.mbar} ${drawerOpen ? styles.mbarMidOpen : ''}`} />
          <span className={`${styles.mbar} ${drawerOpen ? styles.mbar3Open : ''}`} />
        </button>
        <span className={styles.mobileTitle}>Reporter Portal</span>
      </div>

      {/* ── Mobile drawer ── */}
      <div className={`${styles.mobileDrawer} ${drawerOpen ? styles.mobileDrawerOpen : ''}`}>
        <SidebarContents />
      </div>
      {drawerOpen && <div className={styles.mobileBackdrop} onClick={() => setDrawerOpen(false)} />}

      {/* ── Sidebar (desktop) ── */}
      <aside className={styles.sidebar}>
        <SidebarContents />
      </aside>

      {/* ── Main ── */}
      <main className={styles.main}>
        {children}
      </main>
    </div>
  );
}
