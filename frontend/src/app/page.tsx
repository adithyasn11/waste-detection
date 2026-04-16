'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import DarkVeil from '@/components/DarkVeil';
import styles from './landing.module.css';

const features = [
  {
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        <path d="M11 8v6M8 11h6"/>
      </svg>
    ),
    label: 'AI DETECTION',
    title: 'AI-Powered Detection',
    body: 'Upload any photo and instantly identify waste types — plastic bottles, bags, and general waste — with YOLOv8 precision.',
    href: '/detect',
    cta: 'Try Detection →',
    requiresAuth: true,
    accentColor: 'var(--col-primary)',
  },
  {
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
        <circle cx="12" cy="9" r="2.5"/>
      </svg>
    ),
    label: 'LIVE MAP',
    title: 'Community Waste Map',
    body: 'Browse geotagged waste reports on an interactive live map. Filter by type, severity, and cleanup status across the entire region.',
    href: '/map',
    cta: 'Open Map →',
    requiresAuth: true,
    accentColor: 'var(--col-primary)',
  },
  {
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
      </svg>
    ),
    label: 'FIELD REPORTS',
    title: 'Field Reporting',
    body: 'Submit photos from the field with GPS coordinates, building a live database of hotspots for targeted cleanup operations.',
    href: '/auth/signup',
    cta: 'Become a Reporter →',
    requiresAuth: false,
    accentColor: 'var(--col-primary)',
  },
];

const steps = [
  {
    num: '01',
    title: 'Upload a Photo',
    body: 'Take or upload a photo of waste anywhere — a park, street, beach, or trail.',
  },
  {
    num: '02',
    title: 'AI Analyzes It',
    body: 'Our system classifies waste objects instantly with confidence scores and detail.',
  },
  {
    num: '03',
    title: 'Report & Track',
    body: 'Submit with GPS location. The community map updates for cleanup crews.',
  },
];

function OrnamentalDivider() {
  return (
    <div className={styles.ornDivider}>
      <span className={styles.ornLine} />
      <span className={styles.ornDiamond} />
      <span className={styles.ornLine} />
    </div>
  );
}

export default function LandingPage() {
  const { user, isLoading } = useAuth();
  const isLoggedIn = !isLoading && !!user;

  // Logged-in users get the compact dashboard view
  if (!isLoading && isLoggedIn) {
    return (
      <div className={styles.landing}>
        <section className={styles.dashHero}>
          <div className={styles.dashInner}>
            <p className={styles.eyebrow}>Your Dashboard</p>
            <h1 className={styles.dashTitle}>
              Welcome back,{' '}
              <span className={styles.dashAccent}>
                {user!.full_name?.split(' ')[0] || user!.email.split('@')[0]}
              </span>
            </h1>
            <OrnamentalDivider />
            <p className={styles.dashSub}>
              Upload images, map hotspots, and contribute to a cleaner environment.
            </p>
            <div className={styles.heroCta}>
              <Link href="/detect" className={styles.btnPrimary}>Open Detection Tool →</Link>
              <Link href="/map"    className={styles.btnGhost}>View Live Map</Link>
              <Link href="/submit" className={styles.btnGhost}>Submit Report</Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.landing}>

      {/* ── 1. Full-viewport Hero ─────────────────────────────────────────── */}
      <section className={styles.heroFull}>
        <div className={styles.heroBg}>
          <DarkVeil
            hueShift={0}
            noiseIntensity={0}
            scanlineIntensity={0}
            speed={0.5}
            scanlineFrequency={0}
            warpAmount={0}
          />
        </div>

        {/* Left side ornament */}
        <div className={styles.sideOrnLeft}>
          <span className={styles.sideRule} />
          <span className={styles.sideDiamond} />
          <span className={styles.sideLabel}>Environmental AI</span>
          <span className={styles.sideDiamond} />
          <span className={styles.sideRule} />
        </div>

        {/* Right side ornament */}
        <div className={styles.sideOrnRight}>
          <span className={styles.sideRule} />
          <span className={styles.sideDiamond} />
          <span className={styles.sideLabel}>Community Driven</span>
          <span className={styles.sideDiamond} />
          <span className={styles.sideRule} />
        </div>

        {/* Hero content */}
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>AI-Powered · Real-time · Open Source</p>

          <h1 className={styles.heroTitle}>
            <span className={styles.heroTitleLine1}>Detect Waste</span>
            <span className={styles.heroTitleAccent}>Intelligently</span>
          </h1>

          <OrnamentalDivider />

          <p className={styles.heroSub}>
            AI-powered waste detection and community reporting for a cleaner environment.
            Upload a photo and get instant analysis.
          </p>

          <div className={styles.heroCta}>
            <Link href="/auth/signup" className={styles.btnPrimary}>Get Started Free →</Link>
            <Link href="/auth/login"  className={styles.btnGhost}>Sign In</Link>
          </div>

          <p className={styles.heroTrust}>Free to use · No credit card · Open source</p>
        </div>

        {/* Scroll indicator */}
        <div className={styles.scrollIndicator}>
          <span className={styles.scrollLabel}>Scroll</span>
          <span className={styles.scrollRule} />
        </div>
      </section>

      {/* ── 2. Features — light surface ──────────────────────────────────── */}
      <section className={styles.featuresSection} id="features">
        <div className={styles.sectionWrap}>
          <p className={styles.eyebrowDark}>The Platform</p>
          <h2 className={styles.sectionTitle}>What WasteVision Does</h2>
          <OrnamentalDivider />
          <p className={styles.sectionSub}>
            From image upload to community mapping — a complete platform for environmental waste awareness.
          </p>

          <div className={styles.featureGrid}>
            {features.map((f) => {
              const locked = f.requiresAuth;
              return (
                <article
                  key={f.title}
                  className={styles.featureCard}
                  style={{ '--feature-accent': f.accentColor } as React.CSSProperties}
                >
                  {locked && <div className={styles.featureLockBadge}>Sign in to access</div>}
                  <div className={styles.featureIconWrap} style={{ color: f.accentColor }}>
                    {f.icon}
                  </div>
                  <p className={styles.featureLabel}>{f.label}</p>
                  <h3 className={styles.featureTitle}>{f.title}</h3>
                  <p className={styles.featureBody}>{f.body}</p>
                  <Link
                    href={locked ? '/auth/signup' : f.href}
                    className={styles.featureLink}
                    style={{ color: f.accentColor }}
                  >
                    {locked ? 'Create free account →' : f.cta}
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 3. How it works ───────────────────────────────────────────────── */}
      <section className={styles.stepsSection}>
        <div className={styles.sectionWrap}>
          <p className={styles.eyebrow}>The Process</p>
          <h2 className={styles.sectionTitleDark}>How It Works</h2>
          <OrnamentalDivider />
          <p className={styles.sectionSubDark}>Three steps from photo to impact.</p>

          <div className={styles.stepsRow}>
            {steps.map((s, i) => (
              <div key={s.num} className={styles.step}>
                <span className={styles.stepNum}>{s.num}</span>
                {i < steps.length - 1 && <span className={styles.stepConnector} />}
                <h3 className={styles.stepTitle}>{s.title}</h3>
                <p className={styles.stepBody}>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. Testimonial ───────────────────────────────────────────────── */}
      <section className={styles.quoteSection}>
        <div className={styles.quoteInner}>
          <OrnamentalDivider />
          <blockquote className={styles.quoteText}>
            "WasteVision makes it effortless to report waste — the AI identifies exactly what I photographed
            and pins it to the map instantly."
          </blockquote>
          <div className={styles.quoteAttrib}>
            <span className={styles.quoteAuthor}>Field Reporter, Kerala</span>
            <span className={styles.quoteSince}>Using WasteVision since 2024</span>
          </div>
          <OrnamentalDivider />
        </div>
      </section>

      {/* ── 5. Final CTA ─────────────────────────────────────────────────── */}
      <section className={styles.ctaSection}>
        <div className={styles.ctaInner}>
          <p className={styles.eyebrow}>Your Journey Awaits</p>
          <h2 className={styles.ctaTitle}>
            Ready to Make
            <span className={styles.ctaTitleAccent}> an Impact?</span>
          </h2>
          <OrnamentalDivider />
          <p className={styles.ctaBody}>
            Join the community building a live database of waste hotspots for a cleaner planet.
          </p>
          <Link href="/auth/signup" className={styles.btnPrimary}>
            Get Started Free →
          </Link>
          <p className={styles.ctaSmall}>
            Already have an account?{' '}
            <Link href="/auth/login">Sign in</Link>
          </p>
        </div>
      </section>

    </div>
  );
}
