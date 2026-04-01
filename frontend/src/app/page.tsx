'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import heroStyles from './page.module.css';
import styles from './landing.module.css';

export default function LandingPage() {
  const { user, isLoading } = useAuth();

  return (
    <div className={styles.landing}>
      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className={heroStyles.hero}>
        <div className={heroStyles.heroGlow} />
        <div className={heroStyles.heroBadge}>
          <span className={heroStyles.heroBadgeDot} />
          YOLOv8m · 155M weights · 3-class waste detection
        </div>
        <h1 className={heroStyles.heroTitle}>
          Detect Waste
          <span className={heroStyles.heroTitleAccent}> Intelligently</span>
        </h1>
        <p className={heroStyles.heroSub}>
          AI-powered waste detection and community reporting for a cleaner environment.
          Upload a photo and our model identifies waste in milliseconds.
        </p>

        {/* CTA buttons */}
        {!isLoading && (
          <div className={styles.heroCta}>
            {user ? (
              <>
                <Link href="/detect" className={styles.btnPrimary}>
                  Try Detection →
                </Link>
                <Link href="/map" className={styles.btnGhost}>
                  View Live Map
                </Link>
              </>
            ) : (
              <>
                <Link href="/auth/signup" className={styles.btnPrimary}>
                  Get Started Free →
                </Link>
                <Link href="/map" className={styles.btnGhost}>
                  View Live Map
                </Link>
              </>
            )}
          </div>
        )}
      </section>

      {/* ── Stats bar ────────────────────────────────────────────────────────── */}
      <div className={styles.statsBar}>
        <div className={styles.statsInner}>
          {[
            { number: 'YOLOv8m', label: 'Architecture' },
            { number: '155M', label: 'Parameters' },
            { number: '3', label: 'Waste Classes' },
            { number: 'Open', label: 'Source' },
          ].map((s) => (
            <div key={s.label} className={styles.statItem}>
              <span className={styles.statNumber}>{s.number}</span>
              <span className={styles.statLabel}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      <hr className={styles.sectionDivider} />

      {/* ── Features ─────────────────────────────────────────────────────────── */}
      <div className={styles.section}>
        <h2 className={styles.sectionHeading}>What WasteVision Does</h2>
        <p className={styles.sectionSubheading}>
          From image upload to community mapping — a complete platform for environmental waste awareness.
        </p>

        <div className={styles.featureGrid}>
          <div className={styles.featureCard}>
            <span className={styles.featureIcon}>🤖</span>
            <h3 className={styles.featureTitle}>Real-Time AI Detection</h3>
            <p className={styles.featureBody}>
              Upload any photo and YOLOv8m identifies waste objects — plastic bottles,
              plastic bags, and general waste — with high-precision confidence scores.
            </p>
            <Link href="/detect" className={styles.featureLink}>
              Try it now →
            </Link>
          </div>

          <div className={styles.featureCard}>
            <span className={styles.featureIcon}>🗺️</span>
            <h3 className={styles.featureTitle}>Community Waste Map</h3>
            <p className={styles.featureBody}>
              Browse geotagged waste reports from the community on an interactive map.
              Filter by type, severity, and cleanup status.
            </p>
            <Link href="/map" className={styles.featureLink}>
              Open Map →
            </Link>
          </div>

          <div className={styles.featureCard}>
            <span className={styles.featureIcon}>📷</span>
            <h3 className={styles.featureTitle}>Field Reporting</h3>
            <p className={styles.featureBody}>
              Reporters submit photos from the field with GPS coordinates,
              building a live database of waste hotspots for targeted cleanup.
            </p>
            <Link href="/auth/signup" className={styles.featureLink}>
              Become a Reporter →
            </Link>
          </div>
        </div>
      </div>

      <hr className={styles.sectionDivider} />

      {/* ── How it works ─────────────────────────────────────────────────────── */}
      <div className={styles.section}>
        <h2 className={styles.sectionHeading}>How It Works</h2>
        <p className={styles.sectionSubheading}>
          Three simple steps from photo to impact.
        </p>

        <div className={styles.stepsRow}>
          <div className={styles.step}>
            <div className={styles.stepNum}>1</div>
            <h3 className={styles.stepTitle}>Upload a Photo</h3>
            <p className={styles.stepBody}>
              Take or upload a photo of waste anywhere — a park, street, beach, or trail.
              Any image format works.
            </p>
          </div>

          <div className={styles.step}>
            <div className={styles.stepNum}>2</div>
            <h3 className={styles.stepTitle}>AI Analyzes It</h3>
            <p className={styles.stepBody}>
              YOLOv8m runs inference and classifies every waste object with confidence
              scores in under a second.
            </p>
          </div>

          <div className={styles.step}>
            <div className={styles.stepNum}>3</div>
            <h3 className={styles.stepTitle}>Report &amp; Track</h3>
            <p className={styles.stepBody}>
              Submit with your GPS location. The community map updates in real time so
              cleanup crews know where to go.
            </p>
          </div>
        </div>
      </div>

      {/* ── CTA Banner ───────────────────────────────────────────────────────── */}
      <div className={styles.ctaBanner}>
        <div className={styles.ctaBannerInner}>
          <h2 className={styles.ctaTitle}>Ready to detect waste?</h2>
          <p className={styles.ctaBody}>
            The detection model runs in under a second. No account required to try it.
          </p>
          <Link href="/detect" className={styles.btnPrimary}>
            Open Detection Tool →
          </Link>
          <p className={styles.ctaSmall}>
            Or{' '}
            <Link href="/auth/signup">create a free account</Link>
            {' '}to submit field reports and contribute to the map.
          </p>
        </div>
      </div>
    </div>
  );
}
