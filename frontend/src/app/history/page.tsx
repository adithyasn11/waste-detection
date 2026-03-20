'use client';

import { useState } from 'react';
import styles from './page.module.css';

interface Detection {
  class: string;
  confidence: number;
}

interface HistoryEntry {
  id: string;
  image_url: string;
  total_objects: number;
  detections: Detection[];
  timestamp: string;
}

const CLASS_META: Record<string, { emoji: string; color: string; label: string }> = {
  general_waste:  { emoji: '🗑️', color: '#f59e0b', label: 'General Waste' },
  plastic_bag:    { emoji: '🛍️', color: '#ef4444', label: 'Plastic Bag' },
  plastic_bottle: { emoji: '🍼', color: '#3b82f6', label: 'Plastic Bottle' },
};

// Simulated history (will be replaced with Supabase data in future)
const MOCK_HISTORY: HistoryEntry[] = [
  {
    id: '1', image_url: '', total_objects: 3,
    detections: [
      { class: 'plastic_bottle', confidence: 0.94 },
      { class: 'plastic_bag', confidence: 0.87 },
      { class: 'general_waste', confidence: 0.71 },
    ],
    timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
  },
  {
    id: '2', image_url: '', total_objects: 1,
    detections: [{ class: 'plastic_bag', confidence: 0.92 }],
    timestamp: new Date(Date.now() - 1000 * 60 * 23).toISOString(),
  },
  {
    id: '3', image_url: '', total_objects: 0, detections: [],
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: '4', image_url: '', total_objects: 2,
    detections: [
      { class: 'general_waste', confidence: 0.88 },
      { class: 'plastic_bottle', confidence: 0.79 },
    ],
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
];

function timeAgo(isoString: string) {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function HistoryPage() {
  const [filter, setFilter] = useState<string>('all');

  const filtered = MOCK_HISTORY.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'clean') return entry.total_objects === 0;
    return entry.detections.some((d) => d.class === filter);
  });

  const totalScans = MOCK_HISTORY.length;
  const totalDetected = MOCK_HISTORY.reduce((a, e) => a + e.total_objects, 0);
  const mostCommon = Object.entries(
    MOCK_HISTORY.flatMap((e) => e.detections.map((d) => d.class)).reduce<Record<string, number>>((a, c) => {
      a[c] = (a[c] || 0) + 1; return a;
    }, {})
  ).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className={styles.page}>
      <section className={styles.header}>
        <h1 className={styles.title}>Detection <span className={styles.titleAccent}>History</span></h1>
        <p className={styles.subtitle}>
          All past scans and their results.{' '}
          <span className={styles.comingSoon}>🔗 Supabase sync coming soon</span>
        </p>
      </section>

      {/* Stats row */}
      <div className={styles.statsRow}>
        {[
          { icon: '📊', label: 'Total Scans', value: totalScans },
          { icon: '🎯', label: 'Objects Found', value: totalDetected },
          { icon: '🏆', label: 'Most Common',
            value: mostCommon ? CLASS_META[mostCommon[0]]?.label || mostCommon[0] : 'N/A' },
        ].map((s) => (
          <div key={s.label} className={styles.statCard}>
            <span className={styles.statIcon}>{s.icon}</span>
            <div className={styles.statValue}>{s.value}</div>
            <div className={styles.statLabel}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter chips */}
      <div className={styles.filterRow}>
        {[
          { key: 'all', label: 'All' },
          { key: 'clean', label: '✓ Clean' },
          { key: 'general_waste', label: '🗑️ General' },
          { key: 'plastic_bag', label: '🛍️ Bag' },
          { key: 'plastic_bottle', label: '🍼 Bottle' },
        ].map(({ key, label }) => (
          <button
            key={key}
            className={`${styles.filterChip} ${filter === key ? styles.filterChipActive : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* History list */}
      <div className={styles.historyList}>
        {filtered.length === 0 && (
          <div className={styles.emptyFilter}>No results for this filter.</div>
        )}
        {filtered.map((entry, i) => (
          <div key={entry.id} className={styles.historyCard} style={{ animationDelay: `${i * 60}ms` }}>
            <div className={styles.historyMeta}>
              <div className={styles.historyThumb}>
                {entry.total_objects === 0
                  ? <span style={{ fontSize: '1.5rem' }}>✅</span>
                  : <span style={{ fontSize: '1.5rem' }}>🔍</span>}
              </div>
              <div className={styles.historyInfo}>
                <div className={styles.historyObjectCount}>
                  {entry.total_objects === 0
                    ? 'Clean image'
                    : `${entry.total_objects} object${entry.total_objects > 1 ? 's' : ''} detected`}
                </div>
                <div className={styles.historyTime}>{timeAgo(entry.timestamp)}</div>
              </div>
              {entry.total_objects > 0 && (
                <div className={styles.historyClasses}>
                  {entry.detections.map((d, j) => {
                    const m = CLASS_META[d.class] || { emoji: '📦', color: '#667eea', label: d.class };
                    return (
                      <span key={j} className={styles.historyClass} style={{ borderColor: m.color + '40', color: m.color }}>
                        {m.emoji} {Math.round(d.confidence * 100)}%
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.supabaseNote}>
        <span>💡</span>
        <span>
          This page currently shows simulated data. Real detection history will be stored and fetched from{' '}
          <strong>Supabase</strong> once the database integration is implemented.
        </span>
      </div>
    </div>
  );
}
