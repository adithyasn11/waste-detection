'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { getReports, approveReport, rejectReport, flagReport, deleteReport, type AdminReport } from '@/lib/admin-api';
import styles from '../admin.module.css';

const LIMIT = 20;

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'flagged', label: 'Flagged' },
];

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function severityBadge(sev: string) {
  const cls = `badge${sev.charAt(0).toUpperCase() + sev.slice(1)}`;
  return <span className={`${styles.badge} ${styles[cls as keyof typeof styles] || ''}`}>{sev}</span>;
}

function statusBadge(status: string) {
  const cls = `badge${status.charAt(0).toUpperCase() + status.slice(1)}`;
  return <span className={`${styles.badge} ${styles[cls as keyof typeof styles] || ''}`}>{status}</span>;
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<div className={styles.loading}><div className={styles.spinner} /><span>Loading...</span></div>}>
      <AdminReportsContent />
    </Suspense>
  );
}

function AdminReportsContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') || '';

  const [reports, setReports] = useState<AdminReport[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Modal state
  const [modalType, setModalType] = useState<'reject' | 'flag' | null>(null);
  const [modalReportId, setModalReportId] = useState('');
  const [modalReason, setModalReason] = useState('');

  // Detail drawer
  const [selectedReport, setSelectedReport] = useState<AdminReport | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getReports({ limit: LIMIT, offset, status: statusFilter || undefined });
      setReports(res.reports);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [offset, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleApprove = async (id: string) => {
    setActionLoading(id);
    try {
      await approveReport(id);
      setReports((prev) => prev.map((r) => r.id === id ? { ...r, status: 'approved' } : r));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!modalReportId || !modalReason.trim()) return;
    setActionLoading(modalReportId);
    try {
      await rejectReport(modalReportId, modalReason);
      setReports((prev) => prev.map((r) => r.id === modalReportId ? { ...r, status: 'rejected' } : r));
      setModalType(null);
      setModalReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reject failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Permanently delete this report? This cannot be undone.')) return;
    setActionLoading(id);
    try {
      await deleteReport(id);
      setReports(prev => prev.filter(r => r.id !== id));
      if (selectedReport?.id === id) setSelectedReport(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleFlagSubmit = async () => {
    if (!modalReportId || !modalReason.trim()) return;
    setActionLoading(modalReportId);
    try {
      await flagReport(modalReportId, modalReason);
      setReports((prev) => prev.map((r) => r.id === modalReportId ? { ...r, status: 'flagged', is_flagged: true } : r));
      setModalType(null);
      setModalReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Flag failed');
    } finally {
      setActionLoading(null);
    }
  };

  const changeFilter = (v: string) => {
    setStatusFilter(v);
    setOffset(0);
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Report Review Queue</h1>
        <p className={styles.pageSubtitle}>Approve, reject, or flag submitted waste reports</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* Status filter tabs */}
      <div className={styles.filterTabs}>
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${statusFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => changeFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading reports...</span></div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#128196;</div>
          <div className={styles.emptyTitle}>No reports found</div>
          <div className={styles.emptyText}>{statusFilter ? `No ${statusFilter} reports` : 'No reports in the system yet'}</div>
        </div>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Thumbnail</th>
                  <th>Location</th>
                  <th>Class</th>
                  <th>Severity</th>
                  <th>Objects</th>
                  <th>Confidence</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.thumbnail_url || r.media_url ? (
                        <img
                          src={r.thumbnail_url || r.media_url || ''}
                          alt=""
                          className={styles.thumbnail}
                          onClick={() => setSelectedReport(r)}
                          style={{ cursor: 'pointer' }}
                        />
                      ) : (
                        <div className={styles.thumbnail} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: 'var(--col-text-dim)' }}>N/A</div>
                      )}
                    </td>
                    <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.address || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`}
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{r.primary_class?.replace(/_/g, ' ') || '-'}</td>
                    <td>{severityBadge(r.severity)}</td>
                    <td>{r.total_objects}</td>
                    <td>{r.avg_confidence ? `${(r.avg_confidence * 100).toFixed(0)}%` : '-'}</td>
                    <td>{statusBadge(r.status)}</td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(r.created_at)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {r.status === 'pending' && r.submitted_by_role === 'user' && (
                          <>
                            <button
                              className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                              disabled={actionLoading === r.id}
                              onClick={() => handleApprove(r.id)}
                            >
                              {actionLoading === r.id ? '...' : 'Approve'}
                            </button>
                            <button
                              className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                              disabled={actionLoading === r.id}
                              onClick={() => { setModalReportId(r.id); setModalType('reject'); setModalReason(''); }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {!r.is_flagged && r.status !== 'flagged' && (
                          <button
                            className={`${styles.btn} ${styles.btnSmall} ${styles.btnWarning}`}
                            disabled={actionLoading === r.id}
                            onClick={() => { setModalReportId(r.id); setModalType('flag'); setModalReason(''); }}
                          >
                            Flag
                          </button>
                        )}
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                          onClick={() => setSelectedReport(r)}
                        >
                          View
                        </button>
                        <button
                          className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                          disabled={actionLoading === r.id}
                          onClick={() => handleDelete(r.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination */}
            <div className={styles.pagination}>
              <span className={styles.paginationInfo}>
                Showing {offset + 1}–{offset + reports.length}
              </span>
              <div className={styles.paginationBtns}>
                <button
                  className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - LIMIT))}
                >
                  Previous
                </button>
                <button
                  className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                  disabled={reports.length < LIMIT}
                  onClick={() => setOffset(offset + LIMIT)}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Reject / Flag Modal */}
      {modalType && (
        <div className={styles.modalOverlay} onClick={() => setModalType(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {modalType === 'reject' ? 'Reject Report' : 'Flag Report'}
              </h3>
              <button className={styles.btnIcon} onClick={() => setModalType(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  {modalType === 'reject' ? 'Rejection reason' : 'Flag reason'}
                </label>
                <textarea
                  className={styles.textarea}
                  placeholder={modalType === 'reject' ? 'Why is this report being rejected?' : 'Why is this report being flagged?'}
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setModalType(null)}>Cancel</button>
              <button
                className={`${styles.btn} ${modalType === 'reject' ? styles.btnDanger : styles.btnWarning}`}
                disabled={!modalReason.trim() || !!actionLoading}
                onClick={modalType === 'reject' ? handleRejectSubmit : handleFlagSubmit}
              >
                {actionLoading ? 'Processing...' : modalType === 'reject' ? 'Reject' : 'Flag'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Detail Drawer */}
      {selectedReport && (
        <div className={styles.modalOverlay} onClick={() => setSelectedReport(null)}>
          <div className={styles.modal} style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Report Details</h3>
              <button className={styles.btnIcon} onClick={() => setSelectedReport(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              {(selectedReport.thumbnail_url || selectedReport.media_url) && (
                <img
                  src={selectedReport.thumbnail_url || selectedReport.media_url || ''}
                  alt="Report media"
                  className={styles.thumbnailLarge}
                  style={{ width: '100%', height: 'auto', maxHeight: 300, marginBottom: 16 }}
                />
              )}
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Status</span>
                <span className={styles.detailValue}>{statusBadge(selectedReport.status)}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Severity</span>
                <span className={styles.detailValue}>{severityBadge(selectedReport.severity)}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Primary Class</span>
                <span className={styles.detailValue} style={{ textTransform: 'capitalize' }}>{selectedReport.primary_class?.replace(/_/g, ' ') || '-'}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Objects Detected</span>
                <span className={styles.detailValue}>{selectedReport.total_objects}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Avg Confidence</span>
                <span className={styles.detailValue}>{selectedReport.avg_confidence ? `${(selectedReport.avg_confidence * 100).toFixed(1)}%` : '-'}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Location</span>
                <span className={styles.detailValue}>{selectedReport.address || `${selectedReport.latitude.toFixed(5)}, ${selectedReport.longitude.toFixed(5)}`}</span>
              </div>
              {selectedReport.city && (
                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>City / State</span>
                  <span className={styles.detailValue}>{[selectedReport.city, selectedReport.state, selectedReport.country].filter(Boolean).join(', ')}</span>
                </div>
              )}
              {selectedReport.description && (
                <div className={styles.detailRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                  <span className={styles.detailLabel}>Description</span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--col-text)' }}>{selectedReport.description}</span>
                </div>
              )}
              {selectedReport.is_flagged && selectedReport.flag_reason && (
                <div className={styles.detailRow} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                  <span className={styles.detailLabel} style={{ color: '#a855f7' }}>Flag Reason</span>
                  <span style={{ fontSize: '0.82rem', color: '#a855f7' }}>{selectedReport.flag_reason}</span>
                </div>
              )}
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Submitted</span>
                <span className={styles.detailValue}>{new Date(selectedReport.created_at).toLocaleString()}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Report ID</span>
                <span className={styles.detailValue} style={{ fontSize: '0.7rem', fontFamily: 'monospace' }}>{selectedReport.id}</span>
              </div>
            </div>
            <div className={styles.modalFooter}>
              {selectedReport.status === 'pending' && selectedReport.submitted_by_role === 'user' && (
                <>
                  <button
                    className={`${styles.btn} ${styles.btnSuccess}`}
                    disabled={!!actionLoading}
                    onClick={async () => {
                      await handleApprove(selectedReport.id);
                      setSelectedReport({ ...selectedReport, status: 'approved' });
                    }}
                  >
                    Approve
                  </button>
                  <button
                    className={`${styles.btn} ${styles.btnDanger}`}
                    onClick={() => { setModalReportId(selectedReport.id); setModalType('reject'); setModalReason(''); setSelectedReport(null); }}
                  >
                    Reject
                  </button>
                </>
              )}
              <button
                className={`${styles.btn} ${styles.btnDanger}`}
                disabled={!!actionLoading}
                onClick={() => handleDelete(selectedReport.id)}
              >
                Delete
              </button>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setSelectedReport(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
