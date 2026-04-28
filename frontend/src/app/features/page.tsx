import Link from 'next/link';
import styles from './features.module.css';

const features = [
  {
    num: '01',
    tag: 'Computer Vision',
    title: 'AI Waste Detection',
    body: 'Upload any photograph from the field and our YOLOv8m model identifies waste objects in milliseconds. Each detection returns a precise class label, confidence score, and bounding box overlay — giving field teams instant, objective data.',
    detail: 'YOLOv8m · 768×768 · 3 classes · 0.25 threshold',
    href: '/auth/signup',
    cta: 'Try Detection',
  },
  {
    num: '02',
    tag: 'Geospatial Intelligence',
    title: 'Live Pollution Map',
    body: 'Every verified report is GPS-tagged and pinned to a real-time community map. Severity is encoded by colour — from low to critical. Filter by waste category, date range, or geographic region to surface the hotspots that matter.',
    detail: 'Real-time · Severity coded · Full filter suite',
    href: '/auth/signup',
    cta: 'View the Map',
  },
  {
    num: '03',
    tag: 'Field Operations',
    title: 'Verified Reporter Network',
    body: 'Apply to join our vetted network of field reporters. Submit structured reports with AI-assisted detection, GPS coordinates, severity rating, and photographic evidence. Accepted into the admin review queue within 24 hours.',
    detail: 'Admin verified · Structured reports · GPS linked',
    href: '/auth/signup',
    cta: 'Apply as Reporter',
  },
  {
    num: '04',
    tag: 'Remediation',
    title: 'Cleanup Task Management',
    body: 'Hotspots automatically generate cleanup tasks. Reporters can accept assignments, document the work with before-and-after photographs, and submit proof of completion. Every resolved task earns trust points and feeds directly into our impact analytics.',
    detail: 'Task assignment · Proof submission · Impact tracked',
    href: '/auth/signup',
    cta: 'Join the Effort',
  },
  {
    num: '05',
    tag: 'Intelligence',
    title: 'Hotspot Analytics',
    body: 'Spatial clustering algorithms aggregate individual reports into meaningful hotspot summaries. Admins and reporters see density maps, trend lines, and severity distributions — giving environmental teams the data to prioritise resources effectively.',
    detail: 'Spatial clustering · Trend analysis · Admin dashboard',
    href: '/auth/signup',
    cta: 'See Analytics',
  },
  {
    num: '06',
    tag: 'Recognition',
    title: 'Trust & Impact Scores',
    body: 'Every contribution earns recognition. Reporters accumulate trust points for accepted reports, completed cleanups, and community feedback. Impact dashboards surface total waste removed, cleanups completed, and areas cleared.',
    detail: 'Points system · Impact dashboard · Community rank',
    href: '/auth/signup',
    cta: 'Build Your Score',
  },
];

const roles = [
  {
    role: 'Citizen',
    desc: 'Document waste in your neighbourhood, submit reports for admin review, and browse the live pollution map.',
    access: ['AI Detection tool', 'Map browsing', 'Report submission', 'My reports history'],
  },
  {
    role: 'Field Reporter',
    desc: 'Verified professionals who submit structured field reports, accept cleanup tasks, and contribute to hotspot data.',
    access: ['All citizen access', 'Structured report forms', 'Cleanup task queue', 'Impact score & analytics', 'Video scan module'],
  },
  {
    role: 'Administrator',
    desc: 'Platform managers who review reports, verify reporters, manage campaigns, and oversee the full data pipeline.',
    access: ['Full platform access', 'Report & reporter review', 'Campaign management', 'Hotspot curation', 'Model management', 'System analytics'],
  },
];

export default function FeaturesPage() {
  return (
    <div className={styles.page}>

      {/* ── Hero ────────────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroEyebrow}>
          <span className={styles.heroLine} />
          <span className={styles.heroEyebrowText}>Platform Capabilities</span>
          <span className={styles.heroLine} />
        </div>
        <h1 className={styles.heroTitle}>
          Built for the<br />
          <span className={styles.heroAccent}>Field.</span>
        </h1>
        <div className={styles.heroRule} />
        <p className={styles.heroSub}>
          Six interconnected capabilities — from real-time AI detection to community
          cleanup coordination — designed for citizens, reporters, and environmental agencies alike.
        </p>
        <div className={styles.heroCtas}>
          <Link href="/auth/signup" className={styles.btnPrimary}>Get Started Free</Link>
          <Link href="/about"       className={styles.btnGhost}>Read About the Tech</Link>
        </div>
      </section>

      {/* ── Feature grid ────────────────────────────────────────── */}
      <section className={styles.grid}>
        {features.map((f) => (
          <div key={f.num} className={styles.card}>
            <div className={styles.cardMeta}>
              <span className={styles.cardNum}>{f.num}</span>
              <span className={styles.cardTag}>{f.tag}</span>
            </div>
            <h2 className={styles.cardTitle}>{f.title}</h2>
            <p className={styles.cardBody}>{f.body}</p>
            <div className={styles.cardFooter}>
              <span className={styles.cardDetail}>{f.detail}</span>
              <Link href={f.href} className={styles.cardCta}>
                {f.cta} <span className={styles.cardCtaArrow}>→</span>
              </Link>
            </div>
          </div>
        ))}
      </section>

      {/* ── Roles ───────────────────────────────────────────────── */}
      <section className={styles.roles}>
        <div className={styles.rolesInner}>
          <div className={styles.rolesEyebrow}>
            <span className={styles.rolesEyebrowLine} />
            <span className={styles.rolesEyebrowText}>Access Levels</span>
          </div>
          <h2 className={styles.rolesTitle}>Three Roles,<br />One Mission</h2>
          <div className={styles.rolesGrid}>
            {roles.map((r) => (
              <div key={r.role} className={styles.roleCard}>
                <div className={styles.roleCardTop}>
                  <span className={styles.roleDiamond} />
                  <h3 className={styles.roleName}>{r.role}</h3>
                </div>
                <p className={styles.roleDesc}>{r.desc}</p>
                <div className={styles.roleRule} />
                <ul className={styles.roleAccess}>
                  {r.access.map(a => (
                    <li key={a} className={styles.roleAccessItem}>
                      <span className={styles.roleDot} />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────── */}
      <section className={styles.ctaBand}>
        <div className={styles.ctaGlow} />
        <div className={styles.ctaInner}>
          <div className={styles.ctaEyebrow}>
            <span className={styles.ctaEyebrowLine} />
            <span className={styles.ctaEyebrowText}>Begin Today</span>
          </div>
          <h2 className={styles.ctaTitle}>
            Start Making<br />a Difference<span className={styles.ctaAccent}>.</span>
          </h2>
          <div className={styles.ctaActions}>
            <Link href="/auth/signup" className={styles.btnPrimary}>Create Free Account</Link>
            <Link href="/about"       className={styles.btnGhost}>Learn More</Link>
          </div>
        </div>
      </section>

    </div>
  );
}
