import styles from './privacy.module.css';

const sections = [
  {
    num: '01',
    title: 'Information We Collect',
    body: [
      'When you create an account, we collect your email address, full name, and chosen role (citizen, reporter, or administrator). If you sign in via Google OAuth, we receive your name and email as provided by Google.',
      'When you submit a report or use the AI detection tool, we collect the photographs you upload, any GPS coordinates you provide, and the structured data you enter — including severity ratings, descriptions, and location details.',
      'We collect standard server logs including IP addresses, browser type, and pages visited for security and performance monitoring purposes.',
    ],
  },
  {
    num: '02',
    title: 'How We Use Your Information',
    body: [
      'Your account information is used solely to authenticate you, personalise your experience, and — for reporters — to attribute field reports to your verified identity.',
      'Photographs and location data you submit are used to power the AI detection engine, populate the community pollution map, and generate anonymised environmental analytics.',
      'We do not sell, trade, or share your personal information with third parties for marketing purposes. Ever.',
    ],
  },
  {
    num: '03',
    title: 'Data Storage & Security',
    body: [
      'All data is stored on Supabase infrastructure, hosted on Amazon Web Services within the EU region. Supabase employs AES-256 encryption at rest and TLS 1.2+ in transit.',
      'Photographs uploaded for detection or reporting are stored in Supabase Storage with access controlled by Row Level Security policies. Your images are only accessible to you, verified admins, and the AI processing pipeline.',
      'Passwords are never stored by WasteVision. Authentication is handled entirely by Supabase Auth using industry-standard bcrypt hashing for email/password accounts.',
    ],
  },
  {
    num: '04',
    title: 'Cookies & Tracking',
    body: [
      'WasteVision uses session cookies strictly for authentication purposes — to keep you logged in between page visits. These are first-party cookies only.',
      'We do not use third-party tracking cookies, advertising trackers, or analytics services that share data externally. No Facebook Pixel. No Google Analytics.',
      'You may disable cookies in your browser settings. Doing so will require you to sign in on each visit.',
    ],
  },
  {
    num: '05',
    title: 'Your Rights',
    body: [
      'You have the right to access, correct, or delete any personal data we hold about you at any time. Visit your profile settings to update your name, email, or avatar.',
      'To request a full export or deletion of your account data, contact us directly. We will action all requests within 30 days in accordance with applicable data protection law.',
      'You may withdraw consent for location data collection at any point by disabling GPS in your device or browser settings when using the detection and reporting tools.',
    ],
  },
  {
    num: '06',
    title: 'Changes to This Policy',
    body: [
      'We may update this Privacy Policy from time to time to reflect changes in our practices or for legal, operational, or regulatory reasons.',
      'We will notify registered users of material changes via email at least 14 days before they take effect. Continued use of the platform following notification constitutes acceptance of the updated policy.',
      'This policy was last reviewed on 26 April 2026.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className={styles.page}>

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroEyebrow}>
          <span className={styles.heroEyebrowLine} />
          <span className={styles.heroEyebrowText}>Legal</span>
          <span className={styles.heroEyebrowLine} />
        </div>
        <h1 className={styles.heroTitle}>
          Privacy<br />
          <span className={styles.heroAccent}>Policy</span>
        </h1>
        <div className={styles.heroRule} />
        <p className={styles.heroSub}>
          We believe privacy is a right, not a feature. This policy explains plainly
          what data we collect, why we collect it, and how it is protected.
        </p>
        <div className={styles.heroMeta}>
          <span className={styles.heroMetaItem}>Effective: 26 April 2026</span>
          <span className={styles.heroMetaDot}>·</span>
          <span className={styles.heroMetaItem}>WasteVision AI</span>
        </div>
      </section>

      {/* ── Sections ─────────────────────────────────────────────── */}
      <div className={styles.body}>
        {sections.map((s) => (
          <section key={s.num} className={styles.section}>
            <div className={styles.sectionLeft}>
              <span className={styles.sectionNum}>{s.num}</span>
              <h2 className={styles.sectionTitle}>{s.title}</h2>
            </div>
            <div className={styles.sectionRight}>
              {s.body.map((para, i) => (
                <p key={i} className={styles.para}>{para}</p>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* ── Contact ──────────────────────────────────────────────── */}
      <section className={styles.contact}>
        <div className={styles.contactInner}>
          <div className={styles.contactEyebrow}>
            <span className={styles.contactEyebrowLine} />
            <span className={styles.contactEyebrowText}>Questions?</span>
          </div>
          <p className={styles.contactText}>
            If you have any questions about this Privacy Policy or how we handle your data,
            please reach out. We are a small, transparent team and always respond personally.
          </p>
          <a href="mailto:privacy@wastevision.ai" className={styles.contactEmail}>
            privacy@wastevision.ai
          </a>
        </div>
      </section>

    </div>
  );
}
