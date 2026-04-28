import styles from './page.module.css';
import Link from 'next/link';

const STACK = [
  { icon: 'API',  name: 'FastAPI',    desc: 'High-performance Python ASGI backend serving the detection and reporting APIs' },
  { icon: 'AI',   name: 'YOLOv8m',   desc: 'Custom-trained YOLOv8 Medium model — 25.9M parameters, 155 MB weights' },
  { icon: 'ML',   name: 'PyTorch',    desc: 'Deep learning engine powering GPU-accelerated inference at 768×768 resolution' },
  { icon: 'DB',   name: 'Supabase',   desc: 'PostgreSQL + Auth + Storage — fully managed cloud database and object store' },
  { icon: 'WEB',  name: 'Next.js 15', desc: 'React framework powering the frontend with App Router and server components' },
  { icon: 'DATA', name: 'Roboflow',   desc: 'Dataset platform — 2,521 annotated images curated for model training' },
];

const CLASSES = [
  { id: 0, name: 'general_waste',  label: 'General Waste',   color: '#C9A96E',
    desc: 'Non-specific refuse, mixed debris, and unclassified waste items in the environment.' },
  { id: 1, name: 'plastic_bag',    label: 'Plastic Bag',     color: '#C4883A',
    desc: 'Shopping bags, carrier bags, and loose plastic packaging discarded in public spaces.' },
  { id: 2, name: 'plastic_bottle', label: 'Plastic Bottle',  color: '#D4694A',
    desc: 'PET and HDPE bottles, water containers, and beverage packaging.' },
];

const MODEL_STATS = [
  { label: 'Architecture',   value: 'YOLOv8m' },
  { label: 'Parameters',     value: '~25.9M' },
  { label: 'Model Size',     value: '155 MB' },
  { label: 'Training Images',value: '2,521' },
  { label: 'Training Epochs',value: '122 / 150' },
  { label: 'Best mAP50',     value: '0.533' },
  { label: 'Best mAP50-95',  value: '0.355' },
  { label: 'Resolution',     value: '768 × 768' },
  { label: 'Training Time',  value: '~3.6 hrs' },
  { label: 'NMS IoU',        value: '0.7' },
];

export default function AboutPage() {
  return (
    <div className={styles.page}>

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroEyebrow}>
          <span className={styles.heroEyebrowLine} />
          <span className={styles.heroEyebrowText}>The Platform</span>
          <span className={styles.heroEyebrowLine} />
        </div>
        <h1 className={styles.heroTitle}>
          About<br />
          <span className={styles.heroAccent}>WasteVision AI</span>
        </h1>
        <div className={styles.heroRule} />
        <p className={styles.heroSubtitle}>
          An end-to-end AI system for intelligent waste classification using computer vision.
          Built from scratch — from dataset curation to model training to full-stack deployment.
        </p>
        <Link href="/detect" className={styles.heroCtaBtn}>Try the Detector</Link>
      </section>

      {/* ── Mission ──────────────────────────────────────────── */}
      <div className={styles.missionCard}>
        <p className={styles.missionGold}>
          Improper waste disposal is one of the most critical environmental challenges of our time.
          WasteVision AI leverages state-of-the-art computer vision to automatically detect and
          classify waste in images — enabling smarter waste management, cleaner public spaces,
          and greater environmental awareness through technology.
        </p>
      </div>

      {/* ── Model ────────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>
          <span className={styles.sectionEyebrowLine} />
          <span className={styles.sectionEyebrowText}>The Model</span>
        </div>
        <h2 className={styles.sectionTitle}>YOLOv8 Medium</h2>
        <div className={styles.modelGrid}>
          {MODEL_STATS.map(({ label, value }) => (
            <div key={label} className={styles.modelStat}>
              <div className={styles.modelStatValue}>{value}</div>
              <div className={styles.modelStatLabel}>{label}</div>
            </div>
          ))}
        </div>
        <div className={styles.trainingNote}>
          <strong>Training history:</strong> The model progressed through 4 experiments — from{' '}
          <code>YOLOv8n</code> at 640px with 50 epochs to the production{' '}
          <code>YOLOv8m</code> at 768px with 150 epochs and cosine LR scheduling.
          Each iteration improved mAP50 by 5–15%.
        </div>
      </section>

      {/* ── Classes ──────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>
          <span className={styles.sectionEyebrowLine} />
          <span className={styles.sectionEyebrowText}>Detectable Classes</span>
        </div>
        <h2 className={styles.sectionTitle}>Three Waste Categories</h2>
        <div className={styles.classesGrid}>
          {CLASSES.map((cls) => (
            <div key={cls.id} className={styles.classCard}>
              <div className={styles.classId} style={{ color: cls.color }}>
                Class {cls.id}
              </div>
              <h3 className={styles.className}>{cls.label}</h3>
              <code className={styles.classCode}>{cls.name}</code>
              <p className={styles.classDesc}>{cls.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Stack ────────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>
          <span className={styles.sectionEyebrowLine} />
          <span className={styles.sectionEyebrowText}>Technology</span>
        </div>
        <h2 className={styles.sectionTitle}>The Stack</h2>
        <div className={styles.stackGrid}>
          {STACK.map((s) => (
            <div key={s.name} className={styles.stackCard}>
              <span className={styles.stackIcon}>{s.icon}</span>
              <div className={styles.stackName}>{s.name}</div>
              <div className={styles.stackDesc}>{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Dataset ──────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.sectionEyebrow}>
          <span className={styles.sectionEyebrowLine} />
          <span className={styles.sectionEyebrowText}>Training Data</span>
        </div>
        <h2 className={styles.sectionTitle}>The Dataset</h2>
        <div className={styles.datasetCard}>
          <div className={styles.datasetRow}>
            {[
              { label: 'Platform',      value: 'Roboflow' },
              { label: 'Total Images',  value: '2,521' },
              { label: 'Licence',       value: 'CC BY 4.0' },
              { label: 'Format',        value: 'YOLOv8 BBOX' },
            ].map(({ label, value }) => (
              <div key={label} className={styles.datasetStat}>
                <div className={styles.datasetValue}>{value}</div>
                <div className={styles.datasetLabel}>{label}</div>
              </div>
            ))}
          </div>
          <div className={styles.datasetSplits}>
            {[
              { name: 'Training',   count: '~2,100', pct: 83, color: 'var(--col-primary)' },
              { name: 'Validation', count: '~300',   pct: 12, color: 'rgba(201,169,110,0.5)' },
              { name: 'Test',       count: '~120',   pct: 5,  color: 'rgba(201,169,110,0.25)' },
            ].map((s) => (
              <div key={s.name} className={styles.splitRow}>
                <span className={styles.splitName}>{s.name}</span>
                <div className={styles.splitBar}>
                  <div className={styles.splitFill} style={{ width: `${s.pct}%`, background: s.color }} />
                </div>
                <span className={styles.splitCount}>{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
