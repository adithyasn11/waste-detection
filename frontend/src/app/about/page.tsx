import styles from './page.module.css';
import Link from 'next/link';

const STACK = [
  { icon: '⚡', name: 'FastAPI', desc: 'High-performance Python ASGI backend serving the detection API' },
  { icon: '🧠', name: 'YOLOv8m', desc: 'Custom-trained YOLOv8 Medium model — 25.9M params, 155 MB weights' },
  { icon: '🔥', name: 'PyTorch', desc: 'Deep learning engine powering GPU-accelerated inference' },
  { icon: '🗄️', name: 'Supabase', desc: 'PostgreSQL + Auth + Storage — cloud database backend (in progress)' },
  { icon: '⬡', name: 'Next.js 15', desc: 'React framework for the web frontend with App Router' },
  { icon: '📊', name: 'Roboflow', desc: 'Dataset platform — 2,521 annotated images for model training' },
];

const CLASSES = [
  { id: 0, name: 'general_waste', label: 'General Waste', emoji: '🗑️', color: '#f59e0b',
    desc: 'Non-specific waste items, mixed refuse, and debris' },
  { id: 1, name: 'plastic_bag', label: 'Plastic Bag', emoji: '🛍️', color: '#ef4444',
    desc: 'Shopping bags, carrier bags, packaging bags' },
  { id: 2, name: 'plastic_bottle', label: 'Plastic Bottle', emoji: '🍼', color: '#3b82f6',
    desc: 'PET/HDPE bottles, water bottles, containers' },
];

const MODEL_STATS = [
  { label: 'Architecture', value: 'YOLOv8 Medium' },
  { label: 'Parameters', value: '~25.9M' },
  { label: 'Model Size', value: '155 MB' },
  { label: 'Training Images', value: '2,521' },
  { label: 'Training Epochs', value: '122 / 150' },
  { label: 'Best mAP50', value: '0.533' },
  { label: 'Best mAP50-95', value: '0.355' },
  { label: 'Input Resolution', value: '768 × 768 px' },
  { label: 'Training Time', value: '~3.6 hours' },
  { label: 'NMS IoU', value: '0.7' },
];

export default function AboutPage() {
  return (
    <div className={styles.page}>
      {/* Hero */}
      <section className={styles.hero}>
        <h1 className={styles.title}>About <span className={styles.accent}>WasteVision AI</span></h1>
        <p className={styles.subtitle}>
          An end-to-end AI system for intelligent waste classification using computer vision. Built from scratch — 
          from dataset curation to model training to full-stack deployment.
        </p>
        <Link href="/" className={styles.ctaBtn}>Try the Detector →</Link>
      </section>

      {/* Mission */}
      <div className={styles.missionCard}>
        <span className={styles.missionIcon}>🌍</span>
        <div>
          <h2 className={styles.missionTitle}>Our Mission</h2>
          <p className={styles.missionText}>
            Improper waste disposal is one of the most critical environmental challenges of our time. 
            WasteVision AI leverages state-of-the-art computer vision to automatically detect and classify 
            waste in images — enabling smarter waste management, cleaner public spaces, and greater 
            environmental awareness through technology.
          </p>
        </div>
      </div>

      {/* Model info */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionIcon}>🧠</span> The Model
        </h2>
        <div className={styles.modelGrid}>
          {MODEL_STATS.map(({ label, value }) => (
            <div key={label} className={styles.modelStat}>
              <div className={styles.modelStatValue}>{value}</div>
              <div className={styles.modelStatLabel}>{label}</div>
            </div>
          ))}
        </div>

        <div className={styles.trainingNote}>
          <strong>Training history:</strong> The model went through 4 progressive experiments —
          starting from <code>YOLOv8n</code> (nano) with 50 epochs at 640px, gradually scaling to
          the production <code>YOLOv8m</code> (medium) with 150 epochs at 768px and cosine LR scheduling.
          Each iteration improved mAP50 by 5–15%.
        </div>
      </section>

      {/* Classes */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionIcon}>🎯</span> Detectable Classes
        </h2>
        <div className={styles.classesGrid}>
          {CLASSES.map((cls) => (
            <div key={cls.id} className={styles.classCard} style={{ borderColor: cls.color + '30' }}>
              <div className={styles.classEmoji}>{cls.emoji}</div>
              <div className={styles.classId} style={{ background: cls.color + '20', color: cls.color }}>
                Class {cls.id}
              </div>
              <h3 className={styles.className}>{cls.label}</h3>
              <code className={styles.classCode}>{cls.name}</code>
              <p className={styles.classDesc}>{cls.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Tech stack */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionIcon}>⚙️</span> Technology Stack
        </h2>
        <div className={styles.stackGrid}>
          {STACK.map((s) => (
            <div key={s.name} className={styles.stackCard}>
              <span className={styles.stackIcon}>{s.icon}</span>
              <div>
                <div className={styles.stackName}>{s.name}</div>
                <div className={styles.stackDesc}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Dataset */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionIcon}>📊</span> Dataset
        </h2>
        <div className={styles.datasetCard}>
          <div className={styles.datasetRow}>
            {[
              { label: 'Platform', value: 'Roboflow Universe' },
              { label: 'Total Images', value: '2,521' },
              { label: 'License', value: 'CC BY 4.0' },
              { label: 'Format', value: 'YOLOv8 BBOX' },
            ].map(({ label, value }) => (
              <div key={label} className={styles.datasetStat}>
                <div className={styles.datasetValue}>{value}</div>
                <div className={styles.datasetLabel}>{label}</div>
              </div>
            ))}
          </div>
          <div className={styles.datasetSplits}>
            {[
              { name: 'Training', count: '~2,100', pct: 83, color: 'var(--col-primary)' },
              { name: 'Validation', count: '~300', pct: 12, color: 'var(--col-accent)' },
              { name: 'Test', count: '~120', pct: 5, color: '#f59e0b' },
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
