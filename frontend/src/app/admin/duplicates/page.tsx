'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from '../admin.module.css';
import taskStyles from '../cleanup/cleanup.module.css';

interface DuplicatePair {
  id: string;
  report_a_id: string;
  report_b_id: string;
  similarity_score: number;
  distance_meters?: number;
  status: 'pending' | 'confirmed' | 'dismissed';
  reviewed_by: string | null;
  reviewed_at?: string | null;
  created_at: string;
  report_a?: ReportSummary | null;
  report_b?: ReportSummary | null;
}

interface ReportSummary {
  id: string;
  image_url: string | null;
  city?: string | null;
  address?: string | null;
  severity?: string | null;
  created_at?: string | null;
}

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'dismissed', label: 'Dismissed' },
];

function shortId(id: string, n = 8): string {
  return `${id.slice(0, n)}...`;
}

function fmtDateTime(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function similarityPct(score: number): string {
  return `${Math.round((score || 0) * 100)}%`;
}

function similarityColor(score: number): string {
  if (score >= 0.8) return '#ef4444';
  if (score >= 0.5) return '#f59e0b';
  return '#94a3b8';
}

function reportLocation(r?: ReportSummary | null): string {
  if (!r) return 'Unknown location';
  return r.city || r.address || 'Unknown location';
}

export default function AdminDuplicatesPage() {
  const [duplicates, setDuplicates] = useState<DuplicatePair[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selected, setSelected] = useState<DuplicatePair | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`/api/duplicates?${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to load duplicates' }));
        throw new Error(j.detail || 'Failed to load duplicates');
      }
      const data = await res.json();
      setDuplicates(data.duplicates || []);
      setTotalCount(data.count || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleScan = async () => {
    setScanning(true);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch('/api/duplicates/detect', {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Scan failed' }));
        throw new Error(j.detail || 'Scan failed');
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleReview = async (id: string, action: 'confirm' | 'dismiss') => {
    setActionLoading(id + action);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/duplicates/${id}/review`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Action failed' }));
        throw new Error(j.detail || 'Action failed');
      }
      const updated = await res.json();
      setDuplicates(prev => prev.map(d => d.id === id ? {
        ...d,
        status: updated.status,
        reviewed_by: updated.reviewed_by ?? d.reviewed_by,
        reviewed_at: updated.reviewed_at ?? d.reviewed_at,
      } : d));
      setSelected(prev => prev && prev.id === id ? {
        ...prev,
        status: updated.status,
        reviewed_by: updated.reviewed_by ?? prev.reviewed_by,
        reviewed_at: updated.reviewed_at ?? prev.reviewed_at,
      } : prev);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className={styles.pageTitle}>Duplicate Reports</h1>
            <p className={styles.pageSubtitle}>
              Review near-duplicate report pairs detected by proximity analysis
              {!loading ? ` · ${totalCount} total` : ''}
            </p>
          </div>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleScan} disabled={scanning}>
            {scanning ? 'Scanning...' : '🔍 Scan Now'}
          </button>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {STATUS_TABS.map(tab => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${statusFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => setStatusFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading duplicates...</span></div>
      ) : duplicates.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128257;</div>
          <div className={styles.emptyTitle}>No duplicates detected</div>
          <div className={styles.emptyText}>
            {statusFilter ? `No ${statusFilter} duplicate pairs` : 'Click "Scan Now" to detect near-duplicate reports within 100 m'}
          </div>
        </div>
      ) : (
        <div className={taskStyles.taskGrid}>
          {duplicates.map((d) => (
            <div key={d.id} className={taskStyles.taskCard} onClick={() => setSelected(d)} role="button" tabIndex={0}>
              <div className={taskStyles.statusBar} style={{ background: similarityColor(d.similarity_score) }} />

              <div className={taskStyles.cardHero}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', height: '100%' }}>
                  {[d.report_a, d.report_b].map((rep, idx) => (
                    <div key={idx} style={{ position: 'relative', borderRight: idx === 0 ? '1px solid var(--col-border)' : 'none' }}>
                      {rep?.image_url ? (
                        <img
                          src={rep.image_url}
                          alt={`Duplicate report ${idx === 0 ? 'A' : 'B'}`}
                          className={taskStyles.heroImg}
                          style={{ objectFit: 'contain', background: 'rgba(0, 0, 0, 0.45)' }}
                        />
                      ) : (
                        <div className={taskStyles.heroPlaceholder} style={{ height: '100%', borderBottom: 'none' }}>
                          <span>No image</span>
                        </div>
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          top: 6,
                          left: 6,
                          background: 'rgba(0,0,0,0.6)',
                          color: '#fff',
                          borderRadius: 999,
                          padding: '1px 7px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          letterSpacing: '0.06em',
                        }}
                      >
                        {idx === 0 ? 'A' : 'B'}
                      </span>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    position: 'absolute',
                    right: 8,
                    bottom: 8,
                    background: 'rgba(0,0,0,0.68)',
                    border: '1px solid rgba(255,255,255,0.18)',
                    borderRadius: 999,
                    padding: '2px 8px',
                    color: similarityColor(d.similarity_score),
                    fontWeight: 800,
                    fontSize: '0.72rem',
                  }}
                >
                  {similarityPct(d.similarity_score)}
                </div>
              </div>

              <div className={taskStyles.cardContent}>
                <div className={taskStyles.cardBadges}>
                  <span className={`${styles.badge} ${
                    d.status === 'confirmed' ? styles.badgeApproved
                      : d.status === 'dismissed' ? styles.badgeCancelled
                        : styles.badgePending
                  }`}>
                    {d.status}
                  </span>
                </div>
                <h3 className={taskStyles.cardTitle}>
                  {shortId(d.report_a_id, 10)} ↔ {shortId(d.report_b_id, 10)}
                </h3>
                <div className={taskStyles.cardMeta}>
                  <div className={taskStyles.metaRow}>
                    <span>A: {reportLocation(d.report_a)}</span>
                  </div>
                  <div className={taskStyles.metaRow}>
                    <span>B: {reportLocation(d.report_b)}</span>
                  </div>
                  <div className={taskStyles.metaRow}>
                    <span>{d.distance_meters != null ? `${d.distance_meters} m apart` : 'Distance unavailable'}</span>
                  </div>
                  <div className={taskStyles.metaRow}><span>Detected: {fmtDateTime(d.created_at)}</span></div>
                </div>
              </div>
              <div className={taskStyles.cardViewHint}>Click to view full duplicate details →</div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className={styles.modalOverlay} style={{ zIndex: 210 }} onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className={taskStyles.detailModal} style={{ maxWidth: 760 }}>
            <div className={taskStyles.detailHeader}>
              <div className={taskStyles.detailHeaderLeft}>
                <div className={taskStyles.detailBadges}>
                  <span className={`${styles.badge} ${
                    selected.status === 'confirmed' ? styles.badgeApproved
                      : selected.status === 'dismissed' ? styles.badgeCancelled
                        : styles.badgePending
                  }`}>
                    {selected.status}
                  </span>
                  <span className={`${styles.badge} ${styles.badgePending}`} style={{ color: similarityColor(selected.similarity_score) }}>
                    {similarityPct(selected.similarity_score)} similarity
                  </span>
                </div>
                <h2 className={taskStyles.detailTitle}>Duplicate Pair Details</h2>
                <p className={taskStyles.detailId}>Pair ID: {selected.id}</p>
              </div>
              <button className={styles.btnIcon} onClick={() => setSelected(null)} title="Close">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={taskStyles.detailBody}>
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Duplicate Images</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {[selected.report_a, selected.report_b].map((rep, idx) => (
                    <div key={idx} style={{ border: '1px solid var(--col-border)', borderRadius: 10, overflow: 'hidden', background: 'rgba(255,255,255,0.02)' }}>
                      {rep?.image_url ? (
                        <img
                          src={rep.image_url}
                          alt={`Report ${idx === 0 ? 'A' : 'B'}`}
                          style={{ width: '100%', height: 220, objectFit: 'contain', background: 'rgba(0, 0, 0, 0.45)' }}
                        />
                      ) : (
                        <div className={taskStyles.heroPlaceholder} style={{ height: 220, borderBottom: 'none' }}>No image available</div>
                      )}
                      <div style={{ padding: '8px 10px', fontSize: '0.72rem', color: 'var(--col-text-muted)' }}>
                        <strong style={{ color: 'var(--col-text)' }}>{idx === 0 ? 'Report A' : 'Report B'}</strong> · {reportLocation(rep)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Reports</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Report A ID</span>
                    <span className={taskStyles.fieldValue}>{selected.report_a_id}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Report B ID</span>
                    <span className={taskStyles.fieldValue}>{selected.report_b_id}</span>
                  </div>
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Similarity Metrics</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Similarity Score</span>
                    <span className={taskStyles.fieldValue}>{selected.similarity_score}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Similarity Percent</span>
                    <span className={taskStyles.fieldValue}>{similarityPct(selected.similarity_score)}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Distance (meters)</span>
                    <span className={taskStyles.fieldValue}>{selected.distance_meters != null ? String(selected.distance_meters) : '—'}</span>
                  </div>
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Review Metadata</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Current Status</span>
                    <span className={taskStyles.fieldValue}>{selected.status}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Detected At</span>
                    <span className={taskStyles.fieldValue}>{fmtDateTime(selected.created_at)}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Reviewed By</span>
                    <span className={taskStyles.fieldValue}>{selected.reviewed_by || 'Not reviewed'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Reviewed At</span>
                    <span className={taskStyles.fieldValue}>{fmtDateTime(selected.reviewed_at || null)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className={taskStyles.detailFooter}>
              {selected.status !== 'confirmed' && (
                <button
                  className={`${styles.btn} ${styles.btnSuccess}`}
                  disabled={!!actionLoading}
                  onClick={() => handleReview(selected.id, 'confirm')}
                >
                  {actionLoading === selected.id + 'confirm' ? 'Saving...' : 'Confirm Duplicate'}
                </button>
              )}
              {selected.status !== 'dismissed' && (
                <button
                  className={`${styles.btn} ${styles.btnGhost}`}
                  disabled={!!actionLoading}
                  onClick={() => handleReview(selected.id, 'dismiss')}
                >
                  {actionLoading === selected.id + 'dismiss' ? 'Saving...' : 'Dismiss Pair'}
                </button>
              )}
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
