'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface Stats {
  reports_submitted: number;
  cleanups_completed: number;
  total_waste_kg: number;
  plastic_bottles_equivalent: number;
}

const ANIM = `
  @keyframes _rFadeUp {
    from { opacity: 0; transform: translateY(14px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const quickLinks = [
  {
    href: '/reporter/submit',
    label: 'Submit Report',
    desc: 'Upload images, run AI detection, and log a new waste sighting in the field.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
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
    desc: 'Browse all geotagged waste reports and explore the community intelligence layer.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
        <line x1="9" y1="3" x2="9" y2="18" />
        <line x1="15" y1="6" x2="15" y2="21" />
      </svg>
    ),
  },
  {
    href: '/reporter/hotspots',
    label: 'Hotspot Analysis',
    desc: 'Identify high-density waste zones and surface patterns in the data.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    href: '/reporter/my-reports',
    label: 'My Reports',
    desc: 'Review your submission history, statuses, and AI detection results.',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
      </svg>
    ),
  },
];

function StatCard({ value, label, delay }: { value: string; label: string; delay: number }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        minWidth: 0,
        border: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
        borderTop: `1px solid ${hovered ? 'rgba(201,169,110,0.5)' : '#1E1B21'}`,
        borderRadius: 2,
        padding: '20px 24px',
        minHeight: 128,
        background: hovered ? 'rgba(201,169,110,0.03)' : 'transparent',
        transition: 'border-color 0.22s, background 0.22s',
        animation: `_rFadeUp 0.5s ease ${delay}ms both`,
      }}
    >
      <div style={{
        fontFamily: 'var(--font-display)', fontWeight: 300,
        fontSize: 'clamp(1.8rem,3vw,2.6rem)', letterSpacing: '-0.04em',
        color: '#F0EAE2', lineHeight: 1, marginBottom: 8,
      }}>
        {value}
      </div>
      <div style={{
        fontFamily: 'var(--font-mono)', fontSize: 9,
        letterSpacing: '0.18em', textTransform: 'uppercase',
        color: 'rgba(240,234,226,0.35)',
      }}>
        {label}
      </div>
    </div>
  );
}

function ActionCard({ href, label, desc, icon, delay }: {
  href: string; label: string; desc: string;
  icon: React.ReactNode; delay: number;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      href={href}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', flexDirection: 'column', gap: 14,
        padding: '24px 24px 22px',
        minHeight: 220,
        background: hovered ? '#141217' : 'var(--col-card)',
        borderTop: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
        borderRight: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
        borderBottom: `1px solid ${hovered ? 'rgba(201,169,110,0.22)' : '#1E1B21'}`,
        borderLeft: `2px solid ${hovered ? 'var(--col-primary)' : 'rgba(201,169,110,0.28)'}`,
        borderRadius: 2,
        textDecoration: 'none',
        transition: 'background 0.22s, border-color 0.22s',
        cursor: 'pointer',
        animation: `_rFadeUp 0.5s ease ${delay}ms both`,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Faint corner glow on hover */}
      {hovered && (
        <div style={{
          position: 'absolute', top: 0, right: 0,
          width: 120, height: 120,
          background: 'radial-gradient(circle at top right, rgba(201,169,110,0.07), transparent 70%)',
          pointerEvents: 'none',
        }} />
      )}

      {/* Icon */}
      <div style={{
        width: 38, height: 38,
        background: hovered ? 'rgba(201,169,110,0.1)' : 'rgba(201,169,110,0.06)',
        border: `1px solid ${hovered ? 'rgba(201,169,110,0.3)' : 'rgba(201,169,110,0.15)'}`,
        borderRadius: 2,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--col-primary)',
        transition: 'background 0.22s, border-color 0.22s',
        flexShrink: 0,
      }}>
        {icon}
      </div>

      {/* Text */}
      <div style={{ flex: 1 }}>
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600,
          color: '#F0EAE2', marginBottom: 6, letterSpacing: '-0.01em',
        }}>
          {label}
        </div>
        <div style={{
          fontFamily: 'var(--font-body)', fontSize: 13,
          color: 'rgba(240,234,226,0.52)', lineHeight: 1.65,
        }}>
          {desc}
        </div>
      </div>

      {/* Arrow */}
      <div style={{
        alignSelf: 'flex-end',
        fontFamily: 'var(--font-mono)', fontSize: 11,
        color: 'var(--col-primary)', letterSpacing: '0.1em',
        opacity: hovered ? 1 : 0.45,
        transition: 'opacity 0.22s, transform 0.22s',
        transform: hovered ? 'translateX(3px)' : 'translateX(0)',
      }}>
        →
      </div>
    </Link>
  );
}

export default function ReporterDashboard() {
  const { user } = useAuth();
  const firstName = user?.full_name?.split(' ')[0] ?? user?.email?.split('@')[0] ?? 'Reporter';
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch('/api/impact/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.summary) setStats(d.summary); })
      .catch(() => {});
  }, []);

  const fmt = (n: number | undefined, decimals = 0) =>
    n == null ? '—' : decimals > 0 ? n.toFixed(decimals) : String(n);

  return (
    <div style={{
      padding: 'clamp(24px, 3vw, 36px)',
      width: '100%',
      maxWidth: 1240,
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      gap: 0,
      background: 'radial-gradient(ellipse 700px 400px at 60% 0%, rgba(201,169,110,0.05), transparent 65%), var(--col-bg)',
      overflow: 'visible',
      boxSizing: 'border-box',
    }}>
      <style>{ANIM}</style>

      {/* ── Section 1: Hero ── */}
      <div style={{ marginBottom: 24, animation: '_rFadeUp 0.5s ease 0ms both', flexShrink: 0 }}>
        <div style={{
          fontFamily: 'var(--font-mono)', fontSize: 9,
          letterSpacing: '0.24em', textTransform: 'uppercase',
          color: 'var(--col-primary)', opacity: 0.75, marginBottom: 8,
        }}>
          Reporter Portal
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
          <h1 style={{
            fontFamily: 'var(--font-display)', fontWeight: 300,
            fontSize: 'clamp(2rem, 3.4vw, 2.7rem)',
            letterSpacing: '-0.04em', lineHeight: 1.05,
            color: 'var(--col-text)', margin: 0,
          }}>
            Welcome back, {firstName}<span style={{ color: 'var(--col-primary)' }}>.</span>
          </h1>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 10,
            color: 'rgba(240,234,226,0.35)', letterSpacing: '0.08em', flexShrink: 0,
          }}>
            Your field intelligence dashboard
          </span>
        </div>
        <div style={{ height: 1, background: 'var(--col-primary)', opacity: 0.1 }} />
      </div>

      {/* ── Section 2: Stats ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 12,
        marginBottom: 20,
        flexShrink: 0,
      }}>
        <StatCard value={fmt(stats?.reports_submitted)} label="Reports Filed" delay={60} />
        <StatCard value={fmt(stats?.cleanups_completed)} label="Cleanups Done" delay={120} />
        <StatCard value={stats?.total_waste_kg != null ? `${fmt(stats.total_waste_kg, 1)} kg` : '—'} label="Waste Removed" delay={180} />
        <StatCard value={fmt(stats?.plastic_bottles_equivalent)} label="Bottles Diverted" delay={240} />
      </div>

      {/* ── Section 3: Quick actions ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: 14,
        marginBottom: 18,
        flex: '1 1 auto',
        minHeight: 0,
      }}>
        {quickLinks.map((item, i) => (
          <ActionCard
            key={item.href}
            href={item.href}
            label={item.label}
            desc={item.desc}
            icon={item.icon}
            delay={160 + i * 60}
          />
        ))}
      </div>

      {/* ── Section 4: CTA strip ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 16, flexWrap: 'wrap',
        border: '1px solid #1E1B21',
        borderLeft: '2px solid var(--col-primary)',
        borderRadius: 2,
        padding: '16px 22px',
        background: 'rgba(201,169,110,0.03)',
        flexShrink: 0,
        animation: '_rFadeUp 0.5s ease 420ms both',
      }}>
        <div>
          <div style={{
            fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600,
            color: '#F0EAE2', marginBottom: 3,
          }}>
            Ready to make an impact?
          </div>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 9,
            letterSpacing: '0.14em', textTransform: 'uppercase',
            color: 'rgba(240,234,226,0.3)',
          }}>
            Every report brings us closer to a cleaner environment
          </div>
        </div>
        <Link
          href="/reporter/submit"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '11px 22px', borderRadius: 2,
            background: 'var(--col-primary)',
            color: '#09080A',
            fontFamily: 'var(--font-body)', fontSize: 12,
            fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
            textDecoration: 'none',
            flexShrink: 0,
            transition: 'background 0.18s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#D4B87A'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--col-primary)'; }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New Report
        </Link>
      </div>
    </div>
  );
}
