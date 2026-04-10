'use client';

import { useState, useRef, useCallback, useEffect, DragEvent } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from '@/app/page.module.css';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = '/api';

interface Detection {
  class_name: string;
  confidence: number;
}

interface DetectionResult {
  total_objects: number;
  detections: Detection[];
  image_url: string;
  report_id: string | null;
  pending_review: boolean;
  summary: {
    total_objects: number;
    primary_class: string | null;
    avg_confidence: number;
  };
}

const CLASS_META: Record<string, { color: string; label: string }> = {
  general_waste:  { color: '#f59e0b', label: 'General Waste' },
  plastic_bag:    { color: '#ef4444', label: 'Plastic Bag' },
  plastic_bottle: { color: '#3b82f6', label: 'Plastic Bottle' },
};

function getConfidenceLabel(conf: number) {
  if (conf >= 0.9) return 'Very High';
  if (conf >= 0.75) return 'High';
  if (conf >= 0.6) return 'Moderate';
  return 'Low';
}

// GPS: watchPosition for maximum accuracy, stop at ≤20 m or after 15 s
function useHighAccuracyLocation() {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locError, setLocError] = useState('');

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocError('Geolocation not supported by your browser.');
      return;
    }
    let watchId: number | null = null;
    let bestAcc = Infinity;
    let settled = false;

    const stop = () => { if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; } };
    const timer = setTimeout(() => { if (!settled) { settled = true; stop(); } }, 15000);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy: acc } = pos.coords;
        if (acc < bestAcc) {
          bestAcc = acc;
          setCoords({ lat: latitude, lng: longitude });
          setAccuracy(Math.round(acc));
          setLocError('');
        }
        if (acc <= 20 && !settled) { settled = true; clearTimeout(timer); stop(); }
      },
      (err) => {
        clearTimeout(timer); stop();
        setLocError(err.code === err.PERMISSION_DENIED
          ? 'Location permission denied. Your detection will be saved without GPS coordinates.'
          : 'Could not determine your location. Detection will be saved without GPS.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
    return () => { clearTimeout(timer); stop(); };
  }, []);

  return { coords, accuracy, locError };
}

export default function DetectPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <DetectContent />
    </ProtectedRoute>
  );
}

function DetectContent() {
  const { coords, accuracy, locError } = useHighAccuracyLocation();

  const [dragOver, setDragOver]     = useState(false);
  const [preview, setPreview]       = useState<string | null>(null);
  const [loading, setLoading]       = useState(false);
  const [result, setResult]         = useState<DetectionResult | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [fileName, setFileName]     = useState<string | null>(null);
  const fileRef                     = useRef<HTMLInputElement>(null);

  const processFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File too large. Maximum size is 20 MB.');
      return;
    }
    setError(null);
    setResult(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
    uploadAndDetect(file);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords]);

  const uploadAndDetect = async (file: File) => {
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    // Build headers — pass GPS so backend can geocode and store
    const headers: Record<string, string> = {
      'X-CSRF-Token': getCsrfToken() || '',
    };
    if (coords) {
      headers['X-User-Latitude']  = String(coords.lat);
      headers['X-User-Longitude'] = String(coords.lng);
    }

    try {
      const res = await fetch(`${API_URL}/detect/`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error ${res.status}`);
      }
      const data: DetectionResult = await res.json();
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Detection failed. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) processFile(e.dataTransfer.files[0]);
  };

  const reset = () => {
    setPreview(null); setResult(null); setError(null); setFileName(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const classCounts = result?.detections.reduce<Record<string, number>>((acc, d) => {
    acc[d.class_name] = (acc[d.class_name] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className={styles.page}>
      {/* ── Hero ── */}
      <section className={styles.hero}>
        <div className={styles.heroGlow} />
        <div className={styles.heroBadge}>
          <span className={styles.heroBadgeDot} />
          Powered by YOLOv8m · 155M weights · 3-class detection
        </div>
        <h1 className={styles.heroTitle}>
          AI Waste<span className={styles.heroTitleAccent}> Detection</span>
        </h1>
        <p className={styles.heroSub}>
          Upload a photo and our model will identify waste objects instantly.
          Detected waste is automatically submitted for admin review and added to the community map.
        </p>
      </section>

      {/* ── GPS status strip ── */}
      <div style={{ maxWidth: 900, margin: '0 auto 18px', padding: '0 0' }}>
        {locError ? (
          <div style={banner('amber')}>
            <span>⚠</span>
            <span>{locError} Your detection will still be saved — just without a precise pin on the map.</span>
          </div>
        ) : coords ? (
          <div style={banner('green')}>
            <span>✓</span>
            <span>
              Location ready — {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
              {accuracy !== null && (
                <span style={{ opacity: 0.75, marginLeft: 8 }}>
                  (±{accuracy} m{accuracy <= 20 ? ' · high accuracy' : ' · refining…'})
                </span>
              )}
            </span>
          </div>
        ) : (
          <div style={banner('muted')}>
            <span style={{ opacity: 0.5 }}>⏳</span>
            <span>Acquiring your location for accurate map pinpointing…</span>
          </div>
        )}
      </div>

      {/* ── Main content ── */}
      <div className={styles.content}>
        {/* Upload / Preview column */}
        <div className={styles.uploadCol}>
          {!preview ? (
            <div
              className={`${styles.dropzone} ${dragOver ? styles.dropzoneActive : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              role="button" tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
            >
              <div className={styles.dropzoneInner}>
                <div className={styles.dropIcon}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
                    <circle cx="12" cy="13" r="4"/>
                  </svg>
                </div>
                <p className={styles.dropTitle}>Drop your image here</p>
                <p className={styles.dropSub}>or click to browse files</p>
                <div className={styles.dropFormats}>
                  {['JPG', 'PNG', 'JPEG', 'WEBP'].map((f) => (
                    <span key={f} className={styles.dropFormat}>{f}</span>
                  ))}
                </div>
                <p className={styles.dropLimit}>Max 20 MB · Your photo is automatically reported for admin review</p>
              </div>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
                onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])} />
            </div>
          ) : (
            <div className={styles.previewCard}>
              <div className={styles.previewImgWrap}>
                <img src={preview} alt="Uploaded" className={styles.previewImg} />
                {loading && (
                  <div className={styles.scanOverlay}>
                    <div className={styles.scanLine} />
                    {[
                      { top: 8, left: 8 },
                      { top: 8, right: 8, borderLeft: 'none', borderRight: '1px solid #1a56db' },
                      { bottom: 8, left: 8, borderTop: 'none', borderBottom: '1px solid #1a56db' },
                      { bottom: 8, right: 8, borderTop: 'none', borderLeft: 'none', borderBottom: '1px solid #1a56db', borderRight: '1px solid #1a56db' },
                    ].map((s, i) => <div key={i} className={styles.scanCorner} style={s} />)}
                  </div>
                )}
              </div>
              <div className={styles.previewMeta}>
                <span className={styles.previewFileName}>{fileName}</span>
                <button className={styles.resetBtn} onClick={reset}>New Image</button>
              </div>
              {loading && (
                <div className={styles.loadingBar}>
                  <div className={styles.loadingBarFill} />
                  <p className={styles.loadingText}>Running AI inference…</p>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className={styles.errorBox} role="alert">
              <span>!</span> {error}
              <button className={styles.errorClose} onClick={() => setError(null)}>×</button>
            </div>
          )}

          {/* Submitted for review banner */}
          {result?.pending_review && (
            <div style={{
              padding: '14px 16px', borderRadius: 8,
              background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)',
              display: 'flex', gap: 12, alignItems: 'flex-start',
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#4ade80', marginBottom: 3 }}>
                  Submitted for Admin Review
                </div>
                <div style={{ fontSize: '0.78rem', color: 'rgba(74,222,128,0.7)', lineHeight: 1.5 }}>
                  Your detection has been saved as a pending report.
                  {coords
                    ? ' It has been pinned to the map at your current location.'
                    : ' Location was unavailable — report saved without GPS coordinates.'}
                  {' '}An admin will review it shortly.
                </div>
                {result.report_id && (
                  <div style={{ marginTop: 6, fontSize: '0.7rem', color: 'rgba(74,222,128,0.5)', fontFamily: 'monospace' }}>
                    Report ID: {result.report_id}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Results column */}
        <div className={styles.resultsCol}>
          {!result && !loading && (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
              </div>
              <p className={styles.emptyTitle}>Awaiting Detection</p>
              <p className={styles.emptyText}>
                Upload a photo to identify waste. Detected results are automatically
                submitted as a pending report for admin review and community mapping.
              </p>
              <div className={styles.classGrid}>
                {Object.entries(CLASS_META).map(([key, meta]) => (
                  <div key={key} className={styles.classChip}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, display: 'inline-block' }} />
                    <span>{meta.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className={styles.loadingState}>
              <div className={styles.spinner} />
              <p className={styles.loadingStateText}>Analyzing image with YOLOv8m…</p>
              <p className={styles.loadingStateSub}>Non-max suppression · bbox extraction · class mapping</p>
            </div>
          )}

          {result && !loading && (
            <div className={styles.resultsCard}>
              <div className={`${styles.summaryBanner} ${result.total_objects === 0 ? styles.summaryClean : ''}`}>
                <div className={styles.summaryCount}>{result.total_objects === 0 ? '0' : result.total_objects}</div>
                <div>
                  <div className={styles.summaryLabel}>
                    {result.total_objects === 0 ? 'No Waste Detected' : `Object${result.total_objects > 1 ? 's' : ''} Detected`}
                  </div>
                  <div className={styles.summarySubLabel}>
                    {result.total_objects === 0
                      ? 'Image appears clean'
                      : `${Object.keys(classCounts || {}).length} unique categor${Object.keys(classCounts || {}).length > 1 ? 'ies' : 'y'}`}
                  </div>
                </div>
              </div>

              {result.total_objects > 0 && classCounts && (
                <div className={styles.breakdownRow}>
                  {Object.entries(classCounts).map(([cls, cnt]) => {
                    const meta = CLASS_META[cls] || { color: '#1a56db', label: cls };
                    return (
                      <div key={cls} className={styles.breakdownPill} style={{ borderColor: meta.color + '50' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, display: 'inline-block' }} />
                        <span style={{ color: meta.color }}>{meta.label}</span>
                        <span className={styles.breakdownCount}>{cnt}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {result.detections.length > 0 && (
                <div className={styles.detectionList}>
                  <p className={styles.detectionListTitle}>Detailed Results</p>
                  {result.detections.map((det, i) => {
                    const meta = CLASS_META[det.class_name] || { color: '#1a56db', label: det.class_name };
                    const pct = Math.round(det.confidence * 100);
                    return (
                      <div key={i} className={styles.detectionItem} style={{ animationDelay: `${i * 60}ms` }}>
                        <div className={styles.detectionLeft}>
                          <span className={styles.detectionIndex}>{i + 1}</span>
                          <div style={{ width: 12, height: 12, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />
                          <div>
                            <div className={styles.detectionClass}>{meta.label}</div>
                            <div className={styles.detectionRaw}>{det.class_name}</div>
                          </div>
                        </div>
                        <div className={styles.detectionRight}>
                          <div className={styles.confBar}>
                            <div className={styles.confBarFill} style={{ width: `${pct}%`, background: meta.color }} />
                          </div>
                          <div className={styles.confBadge} style={{ background: meta.color + '22', color: meta.color }}>
                            {pct}% · {getConfidenceLabel(det.confidence)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {result.total_objects === 0 && (
                <p className={styles.noWasteText}>No waste detected. The environment looks clean.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function banner(variant: 'green' | 'amber' | 'muted'): React.CSSProperties {
  const map = {
    green: { bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.2)', color: '#4ade80' },
    amber: { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', color: '#fbbf24' },
    muted: { bg: 'rgba(255,255,255,0.03)', border: 'rgba(255,255,255,0.08)', color: 'var(--col-text-muted)' },
  }[variant];
  return {
    display: 'flex', gap: 8, alignItems: 'center',
    padding: '8px 14px', borderRadius: 6,
    background: map.bg, border: `1px solid ${map.border}`,
    color: map.color, fontSize: '0.78rem',
  };
}
