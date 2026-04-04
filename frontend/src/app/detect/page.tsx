'use client';

import { useState, useRef, useCallback, DragEvent } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from '@/app/page.module.css';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface Detection {
  class: string;
  confidence: number;
}

interface DetectionResult {
  total_objects: number;
  detections: Detection[];
  image_url: string;
}

const CLASS_META: Record<string, { color: string; label: string }> = {
  general_waste: { color: '#f59e0b', label: 'General Waste' },
  plastic_bag:   { color: '#ef4444', label: 'Plastic Bag' },
  plastic_bottle: { color: '#3b82f6', label: 'Plastic Bottle' },
};

function getConfidenceLabel(conf: number) {
  if (conf >= 0.9) return 'Very High';
  if (conf >= 0.75) return 'High';
  if (conf >= 0.6) return 'Moderate';
  return 'Low';
}

export default function DetectPage() {
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('File too large. Maximum size is 15 MB.');
      return;
    }

    setError(null);
    setResult(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);

    uploadAndDetect(file);
  }, []);

  const uploadAndDetect = async (file: File) => {
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_URL}/detect`, {
        method: 'POST',
        headers: {
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) throw new Error(`Server error ${res.status}: ${res.statusText}`);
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
    setPreview(null);
    setResult(null);
    setError(null);
    setFileName(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const classCounts = result?.detections.reduce<Record<string, number>>((acc, d) => {
    acc[d.class] = (acc[d.class] || 0) + 1;
    return acc;
  }, {});

  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
    <div className={styles.page}>
      {/* ── Hero ── */}
      <section className={styles.hero}>
        <div className={styles.heroGlow} />
        <div className={styles.heroBadge}>
          <span className={styles.heroBadgeDot} />
          Powered by YOLOv8m · 155M weights · 3-class detection
        </div>
        <h1 className={styles.heroTitle}>
          AI Waste
          <span className={styles.heroTitleAccent}> Detection</span>
        </h1>
        <p className={styles.heroSub}>
          Upload any image and our model will identify and classify waste objects in milliseconds.
        </p>
      </section>

      {/* ── Main content ── */}
      <div className={styles.content}>
        {/* Upload / Preview column */}
        <div className={styles.uploadCol}>
          {!preview ? (
            <div
              id="upload-area"
              className={`${styles.dropzone} ${dragOver ? styles.dropzoneActive : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
            >
              <div className={styles.dropzoneInner}>
                <div className={`${styles.dropIcon} animate-float`}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>
                </div>
                <p className={styles.dropTitle}>Drop your image here</p>
                <p className={styles.dropSub}>or click to browse files</p>
                <div className={styles.dropFormats}>
                  {['JPG', 'PNG', 'JPEG', 'WEBP'].map((f) => (
                    <span key={f} className={styles.dropFormat}>{f}</span>
                  ))}
                </div>
                <p className={styles.dropLimit}>Max file size: 15 MB</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])}
              />
            </div>
          ) : (
            <div className={styles.previewCard}>
              <div className={styles.previewImgWrap}>
                <img src={preview} alt="Uploaded" className={styles.previewImg} />
                {loading && (
                  <div className={styles.scanOverlay}>
                    <div className={styles.scanLine} />
                    <div className={styles.scanCorner} style={{ top: 8, left: 8 }} />
                    <div className={styles.scanCorner} style={{ top: 8, right: 8, borderLeft: 'none', borderRight: '1px solid #1a56db' }} />
                    <div className={styles.scanCorner} style={{ bottom: 8, left: 8, borderTop: 'none', borderBottom: '1px solid #1a56db' }} />
                    <div className={styles.scanCorner} style={{ bottom: 8, right: 8, borderTop: 'none', borderLeft: 'none', borderBottom: '1px solid #1a56db', borderRight: '1px solid #1a56db' }} />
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
        </div>

        {/* Results column */}
        <div className={styles.resultsCol}>
          {!result && !loading && (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </div>
              <p className={styles.emptyTitle}>Awaiting Detection</p>
              <p className={styles.emptyText}>Upload an image to start identifying waste objects using computer vision.</p>

              <div className={styles.classGrid}>
                {Object.entries(CLASS_META).map(([key, meta]) => (
                  <div key={key} className={styles.classChip}>
                    <span style={{ 
                      width: '8px', 
                      height: '8px', 
                      borderRadius: '50%', 
                      background: meta.color,
                      display: 'inline-block'
                    }}></span>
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
                <div className={styles.summaryCount}>
                  {result.total_objects === 0 ? '0' : result.total_objects}
                </div>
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
                        <span style={{ 
                          width: '8px', 
                          height: '8px', 
                          borderRadius: '50%', 
                          background: meta.color,
                          display: 'inline-block'
                        }}></span>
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
                    const meta = CLASS_META[det.class] || { color: '#1a56db', label: det.class };
                    const pct = Math.round(det.confidence * 100);
                    return (
                      <div key={i} className={styles.detectionItem} style={{ animationDelay: `${i * 60}ms` }}>
                        <div className={styles.detectionLeft}>
                          <span className={styles.detectionIndex}>{i + 1}</span>
                          <div style={{ 
                            width: '12px', 
                            height: '12px', 
                            borderRadius: '50%', 
                            background: meta.color,
                            flexShrink: 0
                          }}></div>
                          <div>
                            <div className={styles.detectionClass}>{meta.label}</div>
                            <div className={styles.detectionRaw}>{det.class}</div>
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
                <p className={styles.noWasteText}>
                  No waste detected. The environment looks clean.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </ProtectedRoute>
  );
}
