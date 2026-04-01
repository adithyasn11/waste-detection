'use client';

import Link from 'next/link';

const footerLinks = {
  Product: [
    { href: '/', label: 'Home' },
    { href: '/map', label: 'Live Map' },
    { href: '/detect', label: 'AI Detection' },
    { href: '/stats', label: 'Statistics' },
    { href: '/hotspots', label: 'Hotspots' },
  ],
  Company: [
    { href: '/about', label: 'About' },
    { href: '/about#contact', label: 'Contact' },
    { href: '/about#credits', label: 'Credits' },
    { href: '/reports', label: 'Reports' },
  ],
  Account: [
    { href: '/auth/login', label: 'Sign In' },
    { href: '/auth/signup', label: 'Sign Up' },
    { href: '/auth/forgot-password', label: 'Reset Password' },
  ],
};

export default function Footer() {
  return (
    <footer style={{
      position: 'relative',
      zIndex: 1,
      borderTop: '1px solid var(--col-border)',
      marginTop: '80px',
    }}>
      <div style={{
        maxWidth: '1100px',
        margin: '0 auto',
        padding: '48px 24px 32px',
      }}>
        {/* Top row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '32px',
          marginBottom: '40px',
        }}>
          {/* Brand */}
          <div style={{ maxWidth: '260px' }}>
            <Link href="/" style={{ textDecoration: 'none' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 800,
                fontSize: '1.1rem',
                color: 'var(--col-text)',
              }}>
                <span style={{ fontSize: '1.4rem' }}>⬡</span>
                <span>
                  Waste<span style={{ color: 'var(--col-accent)' }}>Vision</span>
                </span>
                <span style={{
                  fontSize: '0.6rem',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: '9999px',
                  background: 'var(--grad-primary)',
                  color: '#fff',
                  letterSpacing: '0.04em',
                }}>AI</span>
              </div>
            </Link>
            <p style={{
              fontSize: '0.835rem',
              color: 'var(--col-text-muted)',
              marginTop: '10px',
              lineHeight: 1.65,
            }}>
              AI-powered waste detection and community mapping for a cleaner planet.
            </p>
          </div>

          {/* Link columns */}
          <div style={{ display: 'flex', gap: '48px', flexWrap: 'wrap' }}>
            {Object.entries(footerLinks).map(([group, links]) => (
              <div key={group}>
                <p style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--col-text-muted)',
                  marginBottom: '12px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.09em',
                }}>
                  {group}
                </p>
                {links.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    style={{
                      display: 'block',
                      fontSize: '0.875rem',
                      color: 'var(--col-text-muted)',
                      marginBottom: '9px',
                      textDecoration: 'none',
                      transition: 'color 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      (e.target as HTMLElement).style.color = 'var(--col-text)';
                    }}
                    onMouseLeave={(e) => {
                      (e.target as HTMLElement).style.color = 'var(--col-text-muted)';
                    }}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom row */}
        <div style={{
          borderTop: '1px solid var(--col-border)',
          paddingTop: '22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}>
          <span style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
            Built with ❤️ using{' '}
            <strong style={{ color: 'var(--col-primary)' }}>YOLOv8m</strong>
            {' + '}
            <strong style={{ color: 'var(--col-accent)' }}>FastAPI</strong>
            {' + '}
            <strong style={{ color: '#e879f9' }}>Next.js</strong>
          </span>
          <span style={{ fontSize: '0.79rem', color: 'var(--col-text-dim)' }}>
            © {new Date().getFullYear()} WasteVision AI — Educational &amp; environmental research
          </span>
        </div>
      </div>
    </footer>
  );
}
