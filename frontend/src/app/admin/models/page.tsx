'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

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
  created_at: string;
}

export default function AdminModelsPage() {
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/model-versions/', { credentials: 'include' });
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

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>ML Model Versions</h1>
        <p className={styles.pageSubtitle}>Track, compare, and activate YOLO model versions</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading models...</span></div>
      ) : models.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#129302;</div>
          <div className={styles.emptyTitle}>No model versions registered</div>
          <div className={styles.emptyText}>Model versions will appear here once registered via the API</div>
        </div>
      ) : (
        <div className={styles.cardGrid}>
          {models.map((m) => (
            <div key={m.id} className={styles.card} style={m.is_active ? { borderColor: 'rgba(34, 197, 94, 0.4)' } : {}}>
              <div className={styles.cardHeader}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{m.version_name}</div>
                  {m.architecture && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', marginTop: 2 }}>{m.architecture}</div>
                  )}
                </div>
                {m.is_active ? (
                  <span className={`${styles.badge} ${styles.badgeApproved}`}>Active</span>
                ) : (
                  <span className={`${styles.badge} ${styles.badgeUser}`}>Inactive</span>
                )}
              </div>
              <div className={styles.cardBody}>
                {m.description && <p style={{ marginBottom: 10 }}>{m.description}</p>}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px', fontSize: '0.78rem' }}>
                  {m.mAP50 != null && (
                    <div>
                      <span style={{ color: 'var(--col-text-muted)' }}>mAP50: </span>
                      <strong>{(m.mAP50 * 100).toFixed(1)}%</strong>
                    </div>
                  )}
                  {m.mAP5095 != null && (
                    <div>
                      <span style={{ color: 'var(--col-text-muted)' }}>mAP50-95: </span>
                      <strong>{(m.mAP5095 * 100).toFixed(1)}%</strong>
                    </div>
                  )}
                  {m.epochs_trained != null && (
                    <div>
                      <span style={{ color: 'var(--col-text-muted)' }}>Epochs: </span>
                      <strong>{m.epochs_trained}</strong>
                    </div>
                  )}
                  {m.imgsz != null && (
                    <div>
                      <span style={{ color: 'var(--col-text-muted)' }}>Input: </span>
                      <strong>{m.imgsz}x{m.imgsz}</strong>
                    </div>
                  )}
                  {m.file_size_bytes != null && (
                    <div>
                      <span style={{ color: 'var(--col-text-muted)' }}>Size: </span>
                      <strong>{(m.file_size_bytes / 1048576).toFixed(1)} MB</strong>
                    </div>
                  )}
                </div>
              </div>
              <div className={styles.cardFooter}>
                <span style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)' }}>
                  Registered {new Date(m.created_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
