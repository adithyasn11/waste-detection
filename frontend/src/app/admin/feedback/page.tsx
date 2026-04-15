'use client';

import { useCallback, useEffect, useState } from 'react';
import styles from '../admin.module.css';
import taskStyles from '../cleanup/cleanup.module.css';

const API = '/api/admin';
const LIMIT = 20;

interface FeedbackItem {
  id: string;
  report_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  user_profile?: {
    id: string;
    full_name: string | null;
    email: string | null;
    role: string | null;
  } | null;
  report_summary?: {
    id: string;
    status: string | null;
    severity: string | null;
    city: string | null;
    address: string | null;
    created_at: string | null;
  } | null;
}

interface FeedbackStats {
  total_rated: number;
  avg_rating: number;
  total_with_comment: number;
  distribution: Record<string, number>;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function fmtDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function shortId(id: string | null | undefined, length = 8): string {
  if (!id) return '-';
  return `${id.slice(0, length)}...`;
}

function stars(value: number): string {
  const v = Math.max(1, Math.min(5, Math.round(value || 0)));
  return '★'.repeat(v) + '☆'.repeat(5 - v);
}

function ratingColor(value: number): string {
  if (value >= 5) return '#22c55e';
  if (value >= 4) return '#84cc16';
  if (value >= 3) return '#f59e0b';
  if (value >= 2) return '#f97316';
  return '#ef4444';
}

export default function AdminFeedbackPage() {
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState<FeedbackStats | null>(null);
  const [minRating, setMinRating] = useState<string>('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackItem | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const qs = new URLSearchParams();
      qs.set('limit', String(LIMIT));
      qs.set('offset', String(offset));
      if (minRating) qs.set('min_rating', minRating);
      const res = await fetch(`${API}/feedback?${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ detail: 'Failed to load feedback' }));
        throw new Error(j.detail || 'Failed to load feedback');
      }
      const data = await res.json();
      setFeedback(data.feedback || []);
      setTotalCount(data.count || 0);
      if (data.stats) setStats(data.stats);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [offset, minRating]);

  useEffect(() => { load(); }, [load]);

  const maxDist = stats
    ? Math.max(...Object.values(stats.distribution).map(Number), 1)
    : 1;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Detection Feedback</h1>
        <p className={styles.pageSubtitle}>Reporter-submitted star ratings from report submission</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* ── Stats Dashboard ── */}
      {stats && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          gap: '1px',
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: '1.5rem',
        }}>
          {/* Left: key metrics */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '1px',
            background: 'rgba(255,255,255,0.06)',
          }}>
            {[
              {
                label: 'Avg Rating',
                value: stats.avg_rating > 0
                  ? `${stats.avg_rating.toFixed(2)} / 5`
                  : '—',
                sub: stats.avg_rating > 0 ? stars(Math.round(stats.avg_rating)) : 'No data',
                color: stats.avg_rating > 0 ? ratingColor(stats.avg_rating) : 'rgba(255,255,255,0.3)',
              },
              {
                label: 'Total Ratings',
                value: stats.total_rated.toLocaleString(),
                sub: 'reports with rating',
                color: '#60a5fa',
              },
              {
                label: 'With Comments',
                value: stats.total_with_comment.toLocaleString(),
                sub: stats.total_rated > 0
                  ? `${Math.round((stats.total_with_comment / stats.total_rated) * 100)}% of ratings`
                  : '—',
                color: '#a78bfa',
              },
              {
                label: 'Satisfaction',
                value: stats.total_rated > 0
                  ? `${Math.round(
                      ((Number(stats.distribution['4'] || 0) + Number(stats.distribution['5'] || 0))
                        / stats.total_rated) * 100
                    )}%`
                  : '—',
                sub: '4★ or 5★ ratings',
                color: '#34d399',
              },
            ].map(({ label, value, sub, color }) => (
              <div key={label} style={{
                padding: '1.25rem 1.5rem',
                background: 'rgba(10,10,15,0.6)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}>
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)' }}>
                  {label}
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                  {value}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)' }}>{sub}</div>
              </div>
            ))}
          </div>

          {/* Right: distribution bar chart */}
          <div style={{
            background: 'rgba(10,10,15,0.6)',
            padding: '1.25rem 1.75rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '0.55rem',
          }}>
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)', marginBottom: '0.25rem' }}>
              Rating Distribution
            </div>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = Number(stats.distribution[String(star)] || 0);
              const pct = stats.total_rated > 0 ? (count / stats.total_rated) * 100 : 0;
              const barPct = maxDist > 0 ? (count / maxDist) * 100 : 0;
              return (
                <div key={star} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', width: '1.4rem', textAlign: 'right', flexShrink: 0 }}>
                    {star}★
                  </span>
                  <div style={{
                    flex: 1,
                    height: '7px',
                    background: 'rgba(255,255,255,0.07)',
                    borderRadius: '4px',
                    overflow: 'hidden',
                  }}>
                    <div style={{
                      height: '100%',
                      width: `${barPct}%`,
                      background: ratingColor(star),
                      borderRadius: '4px',
                      transition: 'width 0.4s ease',
                    }} />
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)', width: '2.8rem', flexShrink: 0 }}>
                    {count} <span style={{ opacity: 0.55 }}>({pct.toFixed(0)}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className={styles.filterTabs}>
        {[
          { value: '', label: 'All Ratings' },
          { value: '5', label: '5 Stars' },
          { value: '4', label: '4 Stars' },
          { value: '3', label: '3 Stars' },
          { value: '2', label: '2 Stars' },
          { value: '1', label: '1 Star' },
        ].map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${minRating === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => { setMinRating(tab.value); setOffset(0); }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading feedback...</span></div>
      ) : feedback.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#11088;</div>
          <div className={styles.emptyTitle}>No feedback yet</div>
          <div className={styles.emptyText}>Ratings appear here after reporters submit reports with detection feedback</div>
        </div>
      ) : (
        <>
          <div className={taskStyles.taskGrid}>
            {feedback.map((f) => (
              <div key={f.id} className={taskStyles.taskCard} onClick={() => setSelectedFeedback(f)} role="button" tabIndex={0}>
                <div className={taskStyles.statusBar} style={{ background: ratingColor(f.rating) }} />

                <div className={taskStyles.cardHero}>
                  <div className={taskStyles.heroPlaceholder}>
                    <div style={{ fontSize: '1.15rem', color: '#fbbf24', letterSpacing: '0.06em', fontWeight: 700 }}>
                      {stars(f.rating)}
                    </div>
                    <div style={{ fontSize: '0.72rem' }}>{f.rating}/5 rating</div>
                  </div>
                </div>

                <div className={taskStyles.cardContent}>
                  <div className={taskStyles.cardBadges}>
                    <span className={`${styles.badge} ${styles.badgeReporter}`}>{(f.user_profile?.role || 'reporter').toUpperCase()}</span>
                    <span className={`${styles.badge} ${styles.badgePending}`}>{(f.report_summary?.status || 'unknown').toUpperCase()}</span>
                  </div>

                  <h3 className={taskStyles.cardTitle}>
                    {f.user_profile?.full_name || f.user_profile?.email || shortId(f.user_id, 10)}
                  </h3>

                  <p className={taskStyles.cardDesc}>
                    {f.comment?.trim() || 'No additional comment provided.'}
                  </p>

                  <div className={taskStyles.cardMeta}>
                    <div className={taskStyles.metaRow}>
                      <span>{f.report_summary?.city || f.report_summary?.address || 'Unknown location'}</span>
                    </div>
                    <div className={taskStyles.metaRow}>
                      <span>Report: {shortId(f.report_id, 12)}</span>
                    </div>
                    <div className={taskStyles.metaRow}>
                      <span>Submitted {timeAgo(f.created_at)}</span>
                    </div>
                  </div>
                </div>

                <div className={taskStyles.cardViewHint}>Click to view full feedback details →</div>
              </div>
            ))}
          </div>

          <div className={styles.pagination}>
            <span className={styles.paginationInfo}>
              Showing {feedback.length ? offset + 1 : 0}–{offset + feedback.length} of {totalCount}
            </span>
            <div className={styles.paginationBtns}>
              <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Previous</button>
              <button
                className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                disabled={offset + feedback.length >= totalCount}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {selectedFeedback && (
        <div className={styles.modalOverlay} style={{ zIndex: 210 }} onClick={(e) => { if (e.target === e.currentTarget) setSelectedFeedback(null); }}>
          <div className={taskStyles.detailModal} style={{ maxWidth: 800 }}>
            <div className={taskStyles.detailHeader}>
              <div className={taskStyles.detailHeaderLeft}>
                <div className={taskStyles.detailBadges}>
                  <span className={`${styles.badge} ${styles.badgeReporter}`}>{(selectedFeedback.user_profile?.role || 'reporter').toUpperCase()}</span>
                  <span className={`${styles.badge} ${styles.badgePending}`}>{(selectedFeedback.report_summary?.status || 'unknown').toUpperCase()}</span>
                </div>
                <h2 className={taskStyles.detailTitle}>Feedback Details</h2>
                <p className={taskStyles.detailId}>Feedback ID: {selectedFeedback.id}</p>
              </div>
              <button className={styles.btnIcon} onClick={() => setSelectedFeedback(null)} title="Close">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={taskStyles.detailBody}>
              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Feedback Summary</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Rating</span>
                    <span className={taskStyles.fieldValue} style={{ color: '#fbbf24' }}>{stars(selectedFeedback.rating)}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Score</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.rating}/5</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Submitted At</span>
                    <span className={taskStyles.fieldValue}>{fmtDateTime(selectedFeedback.created_at)}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Relative Time</span>
                    <span className={taskStyles.fieldValue}>{timeAgo(selectedFeedback.created_at)}</span>
                  </div>
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Reporter</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Name</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.user_profile?.full_name || 'Not provided'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Email</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.user_profile?.email || 'Not available'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Role</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.user_profile?.role || 'reporter'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>User ID</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.user_id}</span>
                  </div>
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Report Context</div>
                <div className={taskStyles.detailGrid}>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Report ID</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.report_id}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Status</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.report_summary?.status || 'unknown'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Severity</span>
                    <span className={taskStyles.fieldValue}>{selectedFeedback.report_summary?.severity || 'not set'}</span>
                  </div>
                  <div className={taskStyles.detailField}>
                    <span className={taskStyles.fieldLabel}>Location</span>
                    <span className={taskStyles.fieldValue}>
                      {selectedFeedback.report_summary?.city || selectedFeedback.report_summary?.address || 'Unknown location'}
                    </span>
                  </div>
                </div>
              </div>

              <div className={taskStyles.detailSection}>
                <div className={taskStyles.detailSectionTitle}>Comment</div>
                <p className={taskStyles.detailText}>{selectedFeedback.comment?.trim() || 'No comment provided by reporter.'}</p>
              </div>
            </div>

            <div className={taskStyles.detailFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setSelectedFeedback(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
