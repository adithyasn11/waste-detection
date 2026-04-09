'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

const quickLinks = [
  {
    href: '/reporter/submit',
    label: 'Submit Report',
    desc: 'Upload images & run AI detection',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="12" y1="18" x2="12" y2="12" />
        <line x1="9" y1="15" x2="15" y2="15" />
      </svg>
    ),
  },
  {
    href: '/reporter/map',
    label: 'Live Map',
    desc: 'Browse all geotagged reports',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
        <line x1="9" y1="3" x2="9" y2="18" />
        <line x1="15" y1="6" x2="15" y2="21" />
      </svg>
    ),
  },
  {
    href: '/reporter/hotspots',
    label: 'Hotspot Analysis',
    desc: 'View waste concentration data',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    href: '/reporter/my-reports',
    label: 'My Reports',
    desc: 'View your submission history',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
      </svg>
    ),
  },
];

export default function ReporterDashboard() {
  const { user } = useAuth();
  const firstName = user?.full_name?.split(' ')[0] ?? user?.email?.split('@')[0] ?? 'Reporter';

  return (
    <div style={{ padding: '40px 36px', maxWidth: 860 }}>
      {/* Header */}
      <div style={{ marginBottom: 36 }}>
        <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--col-primary)', marginBottom: 10 }}>
          Your Dashboard
        </p>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--col-text)', letterSpacing: '-0.03em', lineHeight: 1.15, marginBottom: 8 }}>
          Welcome back, {firstName}
        </h1>
        <p style={{ fontSize: '0.87rem', color: 'var(--col-text-muted)', lineHeight: 1.6 }}>
          Upload images, map hotspots, and contribute to a cleaner environment.
        </p>
      </div>

      {/* Quick actions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 32 }}>
        {quickLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              padding: '18px 18px',
              background: 'var(--col-card)',
              border: '1px solid var(--col-border)',
              borderRadius: 8,
              textDecoration: 'none',
              transition: 'border-color 0.15s, background 0.15s',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'var(--col-border-mid)';
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'var(--col-border)';
              (e.currentTarget as HTMLElement).style.background = 'var(--col-card)';
            }}
          >
            <span style={{ color: 'var(--col-primary)', display: 'flex' }}>{item.icon}</span>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 3 }}>{item.label}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)' }}>{item.desc}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Primary CTA */}
      <Link
        href="/reporter/submit"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '10px 24px', borderRadius: 6,
          background: 'var(--col-primary)', color: '#fff',
          fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none',
          letterSpacing: '0.01em',
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        New Report
      </Link>
    </div>
  );
}
