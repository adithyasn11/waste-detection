'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

interface Hotspot {
  id: string;
  latitude: number;
  longitude: number;
  report_count: number;
  total_objects: number;
  worst_severity: string;
  dominant_class: string;
  class_breakdown: Record<string, number>;
  address: string | null;
  city: string | null;
  state: string | null;
  latest_report: string | null;
  thumbnail_url: string | null;
}

interface Summary {
  total_reports: number;
  critical_count: number;
  high_count: number;
  class_breakdown: Record<string, number>;
}

function severityBadge(sev: string) {
  const cls = `badge${sev.charAt(0).toUpperCase() + sev.slice(1)}`;
  return <span className={`${styles.badge} ${styles[cls as keyof typeof styles] || ''}`}>{sev}</span>;
}

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '-';
  const diff = Date.now() - new Date(dateStr).getTime();
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function AdminHotspotsPage() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Hotspot | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [hRes, sRes] = await Promise.all([
        fetch('/api/hotspots/?limit=50', { credentials: 'include' }),
        fetch('/api/hotspots/summary', { credentials: 'include' }),
      ]);
      if (!hRes.ok || !sRes.ok) throw new Error('Failed to load hotspots');
      const hData = await hRes.json();
      const sData = await sRes.json();
      setHotspots(hData.hotspots || []);
      setSummary(sData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Pollution Hotspots</h1>
        <p className={styles.pageSubtitle}>Clustered waste report areas ranked by severity</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* Summary KPIs */}
      {summary && (
        <div className={styles.kpiGrid} style={{ marginBottom: 24 }}>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Total Approved Reports</div>
            <div className={styles.kpiValue}>{summary.total_reports}</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Critical Reports</div>
            <div className={styles.kpiValue} style={{ color: '#ef4444' }}>{summary.critical_count}</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>High Severity</div>
            <div className={styles.kpiValue} style={{ color: '#f97316' }}>{summary.high_count}</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Hotspot Clusters</div>
            <div className={styles.kpiValue} style={{ color: '#3b82f6' }}>{hotspots.length}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Calculating hotspots...</span></div>
      ) : hotspots.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#127758;</div>
          <div className={styles.emptyTitle}>No hotspots found</div>
          <div className={styles.emptyText}>Hotspots appear when approved reports cluster in nearby locations</div>
        </div>
      ) : (
        <div className={styles.cardGrid}>
          {hotspots.map((h) => (
            <div key={h.id} className={styles.card} onClick={() => setSelected(h)} style={{ cursor: 'pointer' }}>
              <div className={styles.cardHeader}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>
                    {h.address || `${h.latitude.toFixed(4)}, ${h.longitude.toFixed(4)}`}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>
                    {[h.city, h.state].filter(Boolean).join(', ')}
                  </div>
                </div>
                {severityBadge(h.worst_severity)}
              </div>
              <div className={styles.cardBody}>
                <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontSize: '0.8rem' }}>
                  <span><strong>{h.report_count}</strong> reports</span>
                  <span><strong>{h.total_objects}</strong> objects</span>
                  <span style={{ textTransform: 'capitalize' }}>{h.dominant_class.replace(/_/g, ' ')}</span>
                </div>
                {h.latest_report && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--col-text-dim)' }}>
                    Latest: {timeAgo(h.latest_report)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className={styles.modalOverlay} onClick={() => setSelected(null)}>
          <div className={styles.modal} style={{ maxWidth: 550 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Hotspot Details</h3>
              <button className={styles.btnIcon} onClick={() => setSelected(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              {selected.thumbnail_url && (
                <img src={selected.thumbnail_url} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 'var(--r-md)', marginBottom: 16 }} />
              )}
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Location</span>
                <span className={styles.detailValue}>{selected.address || `${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}`}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Worst Severity</span>
                <span className={styles.detailValue}>{severityBadge(selected.worst_severity)}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Reports in Cluster</span>
                <span className={styles.detailValue}>{selected.report_count}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Total Objects</span>
                <span className={styles.detailValue}>{selected.total_objects}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Dominant Class</span>
                <span className={styles.detailValue} style={{ textTransform: 'capitalize' }}>{selected.dominant_class.replace(/_/g, ' ')}</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <div className={styles.formLabel}>Class Breakdown</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                  {Object.entries(selected.class_breakdown).map(([cls, count]) => (
                    <span key={cls} className={`${styles.badge} ${styles.badgeUser}`} style={{ textTransform: 'capitalize' }}>
                      {cls.replace(/_/g, ' ')}: {count}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
