'use client';

import { useEffect, useState, useCallback } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import { fmtDate as istFmtDate } from '@/lib/date-utils';
import styles from '../admin.module.css';
import PageLoader from '@/components/PageLoader';

interface ModelVersion {
  id: string;
  version_name: string;
  description: string | null;
  architecture: string | null;
  epochs_trained: number | null;
  imgsz: number | null;
  mAP50: number | null;
  mAP5095: number | null;
  is_active: boolean;
  file_size_bytes: number | null;
  weights_path: string | null;
  created_at: string;
  activated_at: string | null;
}

const emptyForm = {
  version_name: '',
  description: '',
  architecture: 'YOLOv8m',
  epochs_trained: '',
  imgsz: '768',
  mAP50: '',
  mAP5095: '',
  file_size_bytes: '',
  weights_path: '',
};

export default function AdminModelsPage() {
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/model-versions', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load models');
      const data = await res.json();
      setModels(Array.isArray(data) ? data : data.models || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRegister = async () => {
    if (!form.version_name.trim()) return setError('Version name is required');
    setActionLoading('register');
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch('/api/model-versions', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({
          version_name: form.version_name.trim(),
          description: form.description.trim() || null,
          architecture: form.architecture.trim() || 'YOLOv8m',
          epochs_trained: form.epochs_trained ? parseInt(form.epochs_trained) : null,
          imgsz: form.imgsz ? parseInt(form.imgsz) : 768,
          mAP50: form.mAP50 ? parseFloat(form.mAP50) : null,
          mAP5095: form.mAP5095 ? parseFloat(form.mAP5095) : null,
          file_size_bytes: form.file_size_bytes ? parseInt(form.file_size_bytes) : null,
          weights_path: form.weights_path.trim() || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || 'Register failed');
      }
      setShowForm(false);
      setForm(emptyForm);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Register failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleActivate = async (id: string) => {
    setActionLoading('activate_' + id);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/model-versions/${id}/activate`, {
        method: 'PUT',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || 'Activate failed');
      }
      setModels(prev => prev.map(m => ({ ...m, is_active: m.id === id })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Activate failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this model version record?')) return;
    setActionLoading('delete_' + id);
    setError('');
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/model-versions/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || 'Delete failed');
      }
      setModels(prev => prev.filter(m => m.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setActionLoading(null);
    }
  };

  const inp = (field: keyof typeof form) => ({
    className: styles.searchInput,
    style: { width: '100%', paddingLeft: 12 } as React.CSSProperties,
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [field]: e.target.value })),
  });

  return (
    <div>
      <div className={styles.pageHeader}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className={styles.pageTitle}>ML Model Versions</h1>
            <p className={styles.pageSubtitle}>Track, compare, and activate YOLO model versions</p>
          </div>
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setShowForm(true)}>
            + Register Model
          </button>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <PageLoader visible={true} />
      ) : models.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#129302;</div>
          <div className={styles.emptyTitle}>No model versions registered</div>
          <div className={styles.emptyText}>Register a model version to track its performance metrics</div>
        </div>
      ) : (
        <div className={styles.cardGrid}>
          {models.map(m => (
            <div key={m.id} className={styles.card} style={m.is_active ? { borderColor: 'rgba(34,197,94,0.4)', background: 'rgba(34,197,94,0.03)' } : {}}>
              <div className={styles.cardHeader}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{m.version_name}</div>
                  {m.architecture && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 2 }}>{m.architecture}</div>
                  )}
                </div>
                {m.is_active
                  ? <span className={`${styles.badge} ${styles.badgeApproved}`}>● Active</span>
                  : <span className={`${styles.badge} ${styles.badgeUser}`}>Inactive</span>
                }
              </div>
              <div className={styles.cardBody}>
                {m.description && <p style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)', marginBottom: 10 }}>{m.description}</p>}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px', fontSize: '0.78rem' }}>
                  {m.mAP50 != null && <div><span style={{ color: 'var(--col-text-muted)' }}>mAP50: </span><strong>{(m.mAP50 * 100).toFixed(1)}%</strong></div>}
                  {m.mAP5095 != null && <div><span style={{ color: 'var(--col-text-muted)' }}>mAP50-95: </span><strong>{(m.mAP5095 * 100).toFixed(1)}%</strong></div>}
                  {m.epochs_trained != null && <div><span style={{ color: 'var(--col-text-muted)' }}>Epochs: </span><strong>{m.epochs_trained}</strong></div>}
                  {m.imgsz != null && <div><span style={{ color: 'var(--col-text-muted)' }}>Input: </span><strong>{m.imgsz}×{m.imgsz}</strong></div>}
                  {m.file_size_bytes != null && <div><span style={{ color: 'var(--col-text-muted)' }}>Size: </span><strong>{(m.file_size_bytes / 1048576).toFixed(1)} MB</strong></div>}
                  {m.weights_path && <div style={{ gridColumn: '1/-1' }}><span style={{ color: 'var(--col-text-muted)' }}>Path: </span><span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>{m.weights_path}</span></div>}
                </div>
              </div>
              <div className={styles.cardFooter} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)' }}>
                  Registered {istFmtDate(m.created_at)}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {!m.is_active && (
                    <button
                      className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                      disabled={!!actionLoading}
                      onClick={() => handleActivate(m.id)}
                    >
                      {actionLoading === 'activate_' + m.id ? '…' : 'Activate'}
                    </button>
                  )}
                  {!m.is_active && (
                    <button
                      className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                      disabled={!!actionLoading}
                      onClick={() => handleDelete(m.id)}
                    >
                      {actionLoading === 'delete_' + m.id ? '…' : 'Delete'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Register Model Modal */}
      {showForm && (
        <div className={styles.modalOverlay} onClick={() => setShowForm(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Register Model Version</h3>
              <button className={styles.btnIcon} onClick={() => setShowForm(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Version Name *</label>
                <input {...inp('version_name')} placeholder="e.g. v2.0-yolov8m" />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Architecture</label>
                <input {...inp('architecture')} placeholder="YOLOv8m" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>mAP50 (0–1)</label>
                  <input {...inp('mAP50')} type="number" step="0.001" min="0" max="1" placeholder="0.854" />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>mAP50-95 (0–1)</label>
                  <input {...inp('mAP5095')} type="number" step="0.001" min="0" max="1" placeholder="0.612" />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Epochs</label>
                  <input {...inp('epochs_trained')} type="number" min="1" placeholder="100" />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Image Size</label>
                  <input {...inp('imgsz')} type="number" placeholder="768" />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>File Size (bytes)</label>
                  <input {...inp('file_size_bytes')} type="number" placeholder="162529280" />
                </div>
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Weights Path</label>
                <input {...inp('weights_path')} placeholder="backend/model/best.pt" />
              </div>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Description</label>
                <input {...inp('description')} placeholder="Retrained on extended dataset..." />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setShowForm(false)}>Cancel</button>
              <button
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={actionLoading === 'register'}
                onClick={handleRegister}
              >
                {actionLoading === 'register' ? 'Registering...' : 'Register'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
