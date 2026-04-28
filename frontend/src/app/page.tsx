'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import styles from './landing.module.css';

interface PublicStats {
  reports_filed: number;
  hotspots_mapped: number;
  cleanups_completed: number;
  cities_covered: number;
}

/* ── Section label ─────────────────────────────────────────────── */
function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.label}>
      <span className={styles.labelLine} />
      <span className={styles.labelText}>{children}</span>
    </div>
  );
}

/* ── Feature column ────────────────────────────────────────────── */
function FeatureCol({ num, tag, title, desc, cta }: {
  num: string; tag: string; title: string; desc: string; cta: string;
}) {
  return (
    <div className={styles.featureCol}>
      <div className={styles.featureColMeta}>
        <span className={styles.featureNum}>{num}</span>
        <span className={styles.featureTag}>{tag}</span>
      </div>
      <h3 className={styles.featureTitle}>{title}</h3>
      <p className={styles.featureDesc}>{desc}</p>
      <div className={styles.featureCta}>
        <span className={styles.featureCtaText}>{cta}</span>
        <span className={styles.featureCtaArrow}>→</span>
      </div>
    </div>
  );
}

/* ── Step row ──────────────────────────────────────────────────── */
function StepRow({ num, title, desc, detail, last }: {
  num: string; title: string; desc: string; detail: string; last?: boolean;
}) {
  return (
    <div className={styles.stepRow} style={last ? { borderBottom: '1px solid var(--col-border)' } : {}}>
      <div className={styles.stepNum}>{num}</div>
      <div className={styles.stepTitle}>{title}</div>
      <div className={styles.stepDescWrap}>
        <p className={styles.stepDesc}>{desc}</p>
        <span className={styles.stepDetail}>{detail}</span>
      </div>
    </div>
  );
}

const features = [
  {
    num: '01', tag: 'AI Detection', title: 'Instant Analysis',
    desc: 'Upload any field photo. YOLOv8m classifies General Waste, Plastic Bags, and Plastic Bottles in milliseconds — with bounding boxes and confidence scores.',
    cta: 'Try Detection',
  },
  {
    num: '02', tag: 'Community Map', title: 'Live Pollution Map',
    desc: 'Every verified report becomes a severity-coded pin. Watch pollution patterns emerge in real time. Filter by waste type, severity, and date.',
    cta: 'View Map',
  },
  {
    num: '03', tag: 'Field Reporting', title: 'Verified Reporters',
    desc: 'Apply to become a verified field reporter. Submit professional reports, accept cleanup assignments, and track your environmental impact.',
    cta: 'Apply as Reporter',
  },
];

const steps = [
  {
    num: '01', title: 'Upload a Photo',
    desc: 'Drag and drop or capture directly from your device. JPG, PNG, or WEBP — any field photo up to 10 MB.',
    detail: 'Supports: .jpg .png .webp · Max 10 MB',
  },
  {
    num: '02', title: 'AI Analyses It',
    desc: 'YOLOv8m scans for General Waste, Plastic Bags, and Plastic Bottles. Each detection returns a class label, bounding box, and confidence score.',
    detail: 'Model: YOLOv8m · 768×768 · 3 classes',
  },
  {
    num: '03', title: 'Report & Track',
    desc: 'GPS-tag your submission, rate detection quality, and submit for review. Once approved, your report appears on the live community pollution map.',
    detail: 'GPS pinned · Admin reviewed · Live map',
  },
];


export default function LandingPage() {
  const { user, isLoading } = useAuth();
  const isLoggedIn = !isLoading && !!user;
  const [liveStats, setLiveStats] = useState<PublicStats | null>(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    fetch('/api/stats/public')
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setLiveStats(d))
      .catch(() => {});
  }, []);

  /* ── Logged-in users: mission control dashboard ── */
  if (!isLoading && isLoggedIn) {
    const firstName = user!.full_name?.split(' ')[0] || user!.email.split('@')[0];

    const hour = new Date().getHours();
    const timeGreet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
    const stats = [
      { value: liveStats ? fmt(liveStats.reports_filed)      : '—', label: 'Reports Filed' },
      { value: liveStats ? fmt(liveStats.hotspots_mapped)    : '—', label: 'Hotspots Mapped' },
      { value: liveStats ? fmt(liveStats.cleanups_completed) : '—', label: 'Cleanups Completed' },
      { value: liveStats ? fmt(liveStats.cities_covered)     : '—', label: 'Cities Covered' },
    ];

    const bentoCards = [
      {
        href: '/detect',
        tag: 'AI Engine',
        title: 'Detect',
        desc: 'Drop any field photo. YOLOv8m returns class labels, bounding boxes, and confidence scores in milliseconds.',
        cta: 'Run detection',
        size: 'bentoDetect',
        corner: '01',
      },
      {
        href: '/map',
        tag: 'Live Data',
        title: 'Live Map',
        desc: 'Scan pollution hotspots, severity clusters, and report density across your city in real time.',
        cta: 'Open map',
        size: 'bentoMap',
        corner: '02',
      },
      {
        href: '/my-reports',
        tag: 'Pipeline',
        title: 'My Reports',
        desc: 'Track every submission from upload to admin verification and live pin placement.',
        cta: 'View reports',
        size: 'bentoReports',
        corner: '03',
      },
      {
        href: '/cleanup',
        tag: 'Field Ops',
        title: 'Cleanups',
        desc: 'Accept active cleanup tasks and close them out with photographic proof uploads.',
        cta: 'Browse tasks',
        size: 'bentoCleanup',
        corner: '04',
      },
      {
        href: '/campaigns',
        tag: 'Community',
        title: 'Campaigns',
        desc: 'Join city-wide cleanup drives and track collective environmental impact in one place.',
        cta: 'Explore',
        size: 'bentoCampaign',
        corner: '05',
      },
    ];

    return (
      <div className={styles.homeDash}>
        {/* ── Hero ── */}
        <section className={styles.homeHero}>
          <div className={styles.homeHeroBg} />
          <div className={styles.homeHeroGlow} />
          <div className={styles.homeHeroInner}>
            <div className={styles.homeHeroBadge}>
              <span className={styles.homeLiveDot} />
              <span className={styles.homeLiveText}>WasteVision · Live</span>
            </div>
            <h1 className={styles.homeGreetLine}>
              {timeGreet},<br />
              <span className={styles.homeGreetName}>{firstName}.</span>
            </h1>
            <p className={styles.homeHeroSub}>
              Your city is generating data right now — detect waste, file reports,
              and close cleanup loops from a single command view.
            </p>
            <div className={styles.homeHeroCtas}>
              <Link href="/detect" className={`${styles.btn} ${styles.btnPrimary}`}>Start Detecting</Link>
              <Link href="/map"    className={`${styles.btn} ${styles.btnGhost}`}>Open Live Map</Link>
            </div>
          </div>
        </section>

        {/* ── Stats strip ── */}
        <div className={styles.homeStats}>
          {stats.map((s) => (
            <div key={s.label} className={styles.homeStatCell}>
              <span className={styles.homeStatValue}>{s.value}</span>
              <span className={styles.homeStatLabel}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* ── Bento grid ── */}
        <div className={styles.homeBento}>
          {bentoCards.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className={`${styles.homeBentoCard} ${styles[card.size]}`}
            >
              <span className={styles.bentoCornerNum}>{card.corner}</span>
              <span className={styles.bentoTag}>{card.tag}</span>
              <h3 className={styles.bentoTitle}>{card.title}</h3>
              <p className={styles.bentoDesc}>{card.desc}</p>
              <span className={styles.bentoCta}>{card.cta} →</span>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.landing}>

      {/* ── 1. HERO ─────────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroTopBorder} />
        <div className={styles.heroBody}>
          <div className={styles.heroBrRight} />
          <div className={styles.heroBrBottomLeft} />

          <div className={styles.heroEyebrow}>
            <span className={styles.heroEyebrowLine} />
            <span className={styles.heroEyebrowText}>Environmental Intelligence</span>
            <span className={styles.heroEyebrowLine} />
          </div>

          <div className={styles.heroLines}>
            {[
              { text: 'Detect Waste',   italic: false },
              { text: 'Map the Crisis', italic: true  },
              { text: 'Drive Cleanup',  italic: false },
            ].map(({ text, italic }, i) => (
              <div key={i} className={`${styles.heroLine} ${italic ? styles.heroLineItalic : ''}`}>
                {text}<span className={styles.heroAccentDot}>.</span>
              </div>
            ))}
          </div>

          <div className={styles.heroRule} />

          <p className={styles.heroSub}>
            An AI-powered platform using YOLOv8 computer vision to detect waste,
            map pollution hotspots, and coordinate community cleanup operations.
          </p>

          <div className={styles.heroCtas}>
            <Link href="/auth/signup" className={`${styles.btn} ${styles.btnPrimary}`}>Get Started Free</Link>
            <Link href="/features"   className={`${styles.btn} ${styles.btnGhost}`}>Explore Features</Link>
          </div>

          <div className={styles.scrollHint}>
            <span className={styles.scrollLine} />
            <span className={styles.scrollLabel}>Scroll</span>
          </div>
        </div>
      </section>

      {/* ── 2. CAPABILITIES ─────────────────────────────────────── */}
      <section className={styles.features}>
        <div className={styles.container}>
          <Label>Capabilities</Label>
          <div className={styles.featureGrid}>
            {features.map(f => <FeatureCol key={f.num} {...f} />)}
          </div>
        </div>
      </section>

      {/* ── 3. HOW IT WORKS ─────────────────────────────────────── */}
      <section className={styles.howItWorks}>
        <div className={styles.container}>
          <Label>How It Works</Label>
          <div>
            {steps.map((s, i) => (
              <StepRow key={s.num} {...s} last={i === steps.length - 1} />
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. QUOTE ────────────────────────────────────────────── */}
      <section className={styles.quote}>
        <div className={styles.quoteGlow} />
        <div className={styles.container} style={{ maxWidth: 860 }}>
          <div className={styles.quoteMark}>&ldquo;</div>
          <p className={styles.quoteText}>
            WasteVision changed how our team documents pollution. What took hours of manual
            cataloguing now takes seconds — and the data quality is unmatched.
          </p>
          <div className={styles.quoteAttrib}>
            <span className={styles.quoteAttribLine} />
            <div>
              <div className={styles.quoteAuthor}>Maria Santos</div>
              <div className={styles.quoteRole}>Sr. Field Reporter — EcoWatch Brazil</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. FINAL CTA ────────────────────────────────────────── */}
      <section className={styles.cta}>
        <div className={styles.ctaGlow} />
        <div className={styles.container}>
          <div className={styles.ctaEyebrow}>
            <span className={styles.ctaEyebrowLine} />
            <span className={styles.ctaEyebrowText}>Join the Mission</span>
          </div>

          <h2 className={styles.ctaTitle}>
            Ready to Make<br />an Impact<span className={styles.ctaAccent}>?</span>
          </h2>

          <p className={styles.ctaBody}>
            Join thousands of citizens and field reporters documenting waste, resolving
            hotspots, and driving measurable environmental change.
          </p>

          <div className={styles.ctaActions}>
            <Link href="/auth/signup" className={`${styles.btn} ${styles.btnPrimary}`}>
              Start Documenting Free
            </Link>
            <span className={styles.ctaSignInLink}>
              Already have an account?{' '}
              <Link href="/auth/login" className={styles.ctaSignInLinkAccent}>Sign in →</Link>
            </span>
          </div>
        </div>
      </section>

    </div>
  );
}
