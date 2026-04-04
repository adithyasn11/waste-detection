'use client';

import { useState, useEffect, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from './hotspots.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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

const CLASS_LABELS: Record<string, string> = {
  general_waste: 'General Waste',
  plastic_bag: 'Plastic Bag',
  plastic_bottle: 'Plastic Bottle',
};

const SEVERITY_FILTERS = ['all', 'critical', 'high', 'medium', 'low'] as const;

function HotspotsContent() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const fetchData = useCallback(async (severity?: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50', offset: '0' });
      if (severity && severity !== 'all') params.set('severity', severity);

      const [hotspotsRes, summaryRes] = await Promise.all([
        fetch(`${API_URL}/hotspots?${params}`, { credentials: 'include' }),
        fetch(`${API_URL}/hotspots/summary`, { credentials: 'include' }),
      ]);

      if (hotspotsRes.status === 403 || summaryRes.status === 403) {
        setError('Access denied. Reporter or Admin role required.');
        return;
      }
      if (!hotspotsRes.ok) throw new Error(`Failed to load hotspots: ${hotspotsRes.status}`);
      if (!summaryRes.ok) throw new Error(`Failed to load summary: ${summaryRes.status}`);

      const hData = await hotspotsRes.json();
      const sData = await summaryRes.json();

      setHotspots(hData.hotspots || []);
      setSummary(sData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hotspots');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(filter);
  }, [filter, fetchData]);

  const severityClass = (sev: string) => {
    if (sev === 'critical') return styles.severityCritical;
    if (sev === 'high') return styles.severityHigh;
    if (sev === 'medium') return styles.severityMedium;
    return styles.severityLow;
  };

  const formatDate = (d: string | null) => {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <h1 className={styles.title}>Pollution Hotspots</h1>
        <p className={styles.subtitle}>
          Clustered waste reports identifying high-pollution areas. Reporter access only.
        </p>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className={styles.summaryRow}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{summary.total_reports}</span>
            <span className={styles.summaryLabel}>Total Reports</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={`${styles.summaryValue} ${styles.critical}`}>{summary.critical_count}</span>
            <span className={styles.summaryLabel}>Critical</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={`${styles.summaryValue} ${styles.high}`}>{summary.high_count}</span>
            <span className={styles.summaryLabel}>High Severity</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{hotspots.length}</span>
            <span className={styles.summaryLabel}>Hotspot Zones</span>
          </div>
        </div>
      )}

      {/* Severity Filter */}
      <div className={styles.filterRow}>
        {SEVERITY_FILTERS.map((f) => (
          <button
            key={f}
            className={`${styles.filterBtn} ${filter === f ? styles.filterBtnActive : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* States */}
      {loading && (
        <div className={styles.loading}>
          <div className={styles.spinner} />
          <span>Loading hotspots...</span>
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      {!loading && !error && hotspots.length === 0 && (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
          </div>
          <p>No hotspots found{filter !== 'all' ? ` for "${filter}" severity` : ''}.</p>
          <p>Hotspots appear when approved reports are clustered by location.</p>
        </div>
      )}

      {/* Hotspot Grid */}
      {!loading && !error && hotspots.length > 0 && (
        <div className={styles.grid}>
          {hotspots.map((h) => (
            <div key={h.id} className={styles.card}>
              {h.thumbnail_url && (
                <img
                  src={h.thumbnail_url}
                  alt={h.address || 'Hotspot'}
                  className={styles.cardThumb}
                  loading="lazy"
                />
              )}
              <div className={styles.cardBody}>
                <div className={styles.cardTop}>
                  <span className={styles.cardAddress}>
                    {h.address || h.city || `${h.latitude.toFixed(4)}, ${h.longitude.toFixed(4)}`}
                  </span>
                  <span className={`${styles.severityBadge} ${severityClass(h.worst_severity)}`}>
                    {h.worst_severity}
                  </span>
                </div>

                <div className={styles.cardStats}>
                  <span className={styles.stat}>
                    Reports: <span className={styles.statValue}>{h.report_count}</span>
                  </span>
                  <span className={styles.stat}>
                    Objects: <span className={styles.statValue}>{h.total_objects}</span>
                  </span>
                </div>

                <div className={styles.classPills}>
                  {Object.entries(h.class_breakdown).map(([cls, count]) => (
                    <span key={cls} className={styles.classPill}>
                      {CLASS_LABELS[cls] || cls} ({count})
                    </span>
                  ))}
                </div>

                {h.latest_report && (
                  <span className={styles.cardDate}>Latest: {formatDate(h.latest_report)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HotspotsPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <HotspotsContent />
    </ProtectedRoute>
  );
}
