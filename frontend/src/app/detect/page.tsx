'use client';

import { useState, useRef, useEffect, useCallback, DragEvent } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import PageLoader from '@/components/PageLoader';
import { getCsrfToken } from '@/lib/auth-utils';
import { usePageTransitionLoader } from '@/lib/usePageTransitionLoader';
import styles from './detect.module.css';

const API_URL = '/api';

interface Detection {
  class_name: string;
  confidence: number;
  bbox_x?: number;
  bbox_y?: number;
  bbox_w?: number;
  bbox_h?: number;
}

interface DetectResult {
  image_url: string;
  summary: { total_objects: number; primary_class: string | null; avg_confidence: number };
  detections: Detection[];
}

const CLASS_META: Record<string, { color: string; label: string }> = {
  general_waste: { color: 'var(--col-primary)', label: 'General Waste' },
  plastic_bag: { color: 'var(--col-primary)', label: 'Plastic Bag' },
  plastic_bottle: { color: 'var(--col-primary)', label: 'Plastic Bottle' },
};

const SEVERITY_COLOR: Record<string, string> = {
  low: 'var(--col-primary)', medium: 'var(--col-primary)', high: 'var(--col-primary)', critical: 'var(--col-primary)',
};
const SEVERITY_BG: Record<string, string> = {
  low: 'rgba(201,169,110,0.14)', medium: 'rgba(201,169,110,0.14)', high: 'rgba(201,169,110,0.14)', critical: 'rgba(201,169,110,0.14)',
};

function confLabel(c: number) {
  if (c >= 0.9) return 'Very High';
  if (c >= 0.75) return 'High';
  if (c >= 0.6) return 'Moderate';
  return 'Low';
}

function autoSeverity(total: number, conf: number): string {
  if (total === 0) return 'low';
  if (total >= 10 || conf >= 0.85) return 'high';
  if (total >= 5  || conf >= 0.65) return 'medium';
  return 'low';
}

// ── GPS hook ──────────────────────────────────────────────────────────────────

function useGPS() {
  const [coords, setCoords]   = useState<{ lat: number; lng: number } | null>(null);
  const [accuracy, setAcc]    = useState<number | null>(null);
  const [locError, setLocErr] = useState('');

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocErr('Geolocation not supported. Enable location services to submit map-pinned reports.');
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
          setAcc(Math.round(acc));
          setLocErr('');
        }
        if (acc <= 20 && !settled) { settled = true; clearTimeout(timer); stop(); }
      },
      (err) => {
        clearTimeout(timer); stop();
        setLocErr(err.code === err.PERMISSION_DENIED
          ? 'Location permission denied. Allow location access to submit a map-pinned report.'
          : 'Could not determine your location. Please retry once GPS is available.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
    return () => { clearTimeout(timer); stop(); };
  }, []);

  return { coords, accuracy, locError };
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function DetectPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <DetectContent />
    </ProtectedRoute>
  );
}

// ── Content ───────────────────────────────────────────────────────────────────

type Step = 'upload' | 'review' | 'done';

function DetectContent() {
  const { coords, accuracy, locError } = useGPS();
  const loaderVisible = usePageTransitionLoader(false);

  // upload / detect state
  const [dragOver, setDragOver]   = useState(false);
  const [preview, setPreview]     = useState<string | null>(null);
  const [file, setFile]           = useState<File | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [result, setResult]       = useState<DetectResult | null>(null);
  const [detError, setDetError]   = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  // review form state
  const [severity, setSeverity]                     = useState('medium');
  const [description, setDescription]               = useState('');
  const [detectionRating, setDetectionRating]       = useState(0);
  const [hoveredStar, setHoveredStar]               = useState(0);
  const [detectionFeedback, setDetectionFeedback]   = useState('');

  // submit state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reportId, setReportId] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('upload');

  // Cleanup preview URL
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const processFile = useCallback((f: File) => {
    if (!f.type.startsWith('image/')) { setDetError('Please upload a valid image file (JPG, PNG, WEBP).'); return; }
    if (f.size > 20 * 1024 * 1024)    { setDetError('File too large. Maximum size is 20 MB.'); return; }
    setDetError(null); setResult(null);
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setStep('upload');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
  };

  const handleDetect = async () => {
    if (!file) return;
    setDetecting(true); setDetError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch(`${API_URL}/detect/`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Detection failed');
      setResult(data);
      // Pre-fill severity from AI results
      setSeverity(autoSeverity(data.summary.total_objects, data.summary.avg_confidence));
      setStep('review');
    } catch (err: unknown) {
      setDetError(err instanceof Error ? err.message : 'Detection failed');
    } finally {
      setDetecting(false);
    }
  };

  const handleSubmit = async () => {
    if (!result || !file) return;
    if (detectionRating < 1) { setSubmitError('Please rate the AI detection (1–5 stars) before submitting.'); return; }
    if (!coords) {
      setSubmitError('Location is required to submit. Wait for GPS lock and try again.');
      return;
    }
    setSubmitting(true); setSubmitError('');

    const body: Record<string, unknown> = {
      media_url:          result.image_url,
      media_type:         'image',
      original_filename:  file.name,
      file_size_bytes:    file.size,
      description:        description || 'Waste spotted via WasteVision AI Detect.',
      severity,
      total_objects:      result.summary.total_objects,
      primary_class:      result.summary.primary_class,
      avg_confidence:     result.summary.avg_confidence,
      detections:         result.detections,
      detection_rating:   detectionRating,
      detection_feedback: detectionFeedback || null,
      source_type:        'user_submit',
    };
    body.latitude = coords.lat;
    body.longitude = coords.lng;

    try {
      const res = await fetch(`${API_URL}/reports/user-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Submit failed');
      setReportId(data.report_id);
      setStep('done');
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null); setFile(null); setResult(null); setDetError(null);
    setDescription(''); setSeverity('medium'); setDetectionRating(0);
    setHoveredStar(0); setDetectionFeedback('');
    setSubmitError(''); setReportId(null); setStep('upload');
    if (fileRef.current) fileRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
  };

  const classCounts = result?.detections.reduce<Record<string, number>>((acc, d) => {
    acc[d.class_name] = (acc[d.class_name] || 0) + 1;
    return acc;
  }, {});

  const stepIdx = step === 'upload' ? 0 : step === 'review' ? 1 : 2;

  return (
    <div className={styles.page}>
      <PageLoader visible={loaderVisible} />

      {/* Compact top bar */}
      <div className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <span className={styles.topBarDot} />
          <span className={styles.topBarTitle}>AI Detect</span>
          <span className={styles.topBarSub}>YOLOv8m · 3-class</span>
        </div>
        {/* Step indicator inline */}
        <div className={styles.stepBar}>
          {(['upload', 'review', 'done'] as Step[]).map((s, i) => (
            <div key={s} className={`${styles.stepItem} ${i < stepIdx ? styles.stepDone : ''} ${i === stepIdx ? styles.stepActive : ''}`}>
              <div className={styles.stepNum}>
                {i < stepIdx ? (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : i + 1}
              </div>
              <span className={styles.stepLabel}>
                {s === 'upload' ? 'Upload' : s === 'review' ? 'Review' : 'Done'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* GPS banner */}
      <div className={styles.gpsBanner}>
        {locError ? (
          <div style={gpsBannerStyle('amber')}>
            <span>⚠</span>
            <span>{locError}</span>
          </div>
        ) : coords ? (
          <div style={gpsBannerStyle('green')}>
            <span>✓</span>
            <span>
              Location locked — {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              {accuracy !== null && (
                <span style={{ opacity: 0.7, marginLeft: 8 }}>
                  (±{accuracy} m{accuracy <= 20 ? ' · high accuracy' : ' · refining…'})
                </span>
              )}
            </span>
          </div>
        ) : (
          <div style={gpsBannerStyle('muted')}>
            <span style={{ opacity: 0.5 }}>⏳</span>
            <span>Acquiring your location for map pinpointing…</span>
          </div>
        )}
      </div>

      {/* ── Step 1 & 2: two-column layout ── */}
      {step !== 'done' && (
        <div className={styles.grid}>

          {/* LEFT — upload / preview */}
          <div className={styles.leftCol}>
            {!preview ? (
              <div
                className={`${styles.dropzone} ${dragOver ? styles.dropzoneActive : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
              >
                <div className={styles.dropInner}>
                  <div className={styles.dropIcon}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--col-primary)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
                      <circle cx="12" cy="13" r="4"/>
                    </svg>
                  </div>
                  <p className={styles.dropTitle}>Add a photo</p>
                  {/* Desktop: click to browse */}
                  <button
                    type="button"
                    className={`${styles.dropDesktopBtn}`}
                    onClick={() => fileRef.current?.click()}
                  >
                    Browse files
                  </button>
                  {/* Mobile: two options */}
                  <div className={styles.mobilePickRow}>
                    <button
                      type="button"
                      className={styles.mobilePickBtn}
                      onClick={() => cameraRef.current?.click()}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/>
                        <circle cx="12" cy="13" r="4"/>
                      </svg>
                      Take Photo
                    </button>
                    <button
                      type="button"
                      className={`${styles.mobilePickBtn} ${styles.mobilePickBtnGhost}`}
                      onClick={() => fileRef.current?.click()}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                      </svg>
                      Gallery
                    </button>
                  </div>
                  <div className={styles.dropFormats}>
                    {['JPG', 'PNG', 'JPEG', 'WEBP'].map((f) => (
                      <span key={f} className={styles.dropFormat}>{f}</span>
                    ))}
                  </div>
                  <p className={styles.dropNote}>Max 20 MB · Use real field photos for accurate results</p>
                </div>
                {/* Gallery picker — all devices */}
                <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
                  onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])} />
                {/* Camera capture — mobile only */}
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }}
                  onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])} />
              </div>
            ) : (
              <div className={styles.previewCard}>
                <div className={styles.previewImgWrap}>
                  <img src={preview} alt="Uploaded" className={styles.previewImg} />
                  {detecting && (
                    <div className={styles.scanOverlay}>
                      <div className={styles.scanLine} />
                      {[
                        { top: 8, left: 8 },
                        { top: 8, right: 8, borderLeft: 'none', borderRight: '1.5px solid var(--col-primary)' },
                        { bottom: 8, left: 8, borderTop: 'none', borderBottom: '1.5px solid var(--col-primary)' },
                        { bottom: 8, right: 8, borderTop: 'none', borderLeft: 'none', borderBottom: '1.5px solid var(--col-primary)', borderRight: '1.5px solid var(--col-primary)' },
                      ].map((s, i) => (
                        <div key={i} className={styles.scanCorner} style={s} />
                      ))}
                    </div>
                  )}
                </div>
                <div className={styles.previewFooter}>
                  <span className={styles.previewName}>{file?.name}</span>
                  <button className={styles.changeBtn} onClick={reset}>Change</button>
                </div>
                {detecting && (
                  <div className={styles.loadBar}>
                    <div className={styles.loadBarTrack}>
                      <div className={styles.loadBarFill} />
                    </div>
                    <p className={styles.loadBarText}>Running YOLOv8m inference…</p>
                  </div>
                )}
              </div>
            )}

            {/* Detect button — step 1 only */}
            {step === 'upload' && preview && !detecting && (
              <div className={styles.detectRow}>
                <button className={styles.btnGhost} onClick={reset}>Clear</button>
                <button className={styles.btnPrimary} onClick={handleDetect} disabled={detecting}>
                  Run AI Detection →
                </button>
              </div>
            )}

            {detError && (
              <div className={styles.errorBox} role="alert">
                <span>!</span> {detError}
                <button className={styles.errorClose} onClick={() => setDetError(null)}>×</button>
              </div>
            )}
          </div>

          {/* RIGHT — results / review form */}
          <div className={styles.rightCol}>

            {/* Step 1 right: empty / waiting state */}
            {step === 'upload' && !detecting && (
              <div className={styles.emptyState}>
                <div className={styles.emptyIcon}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.4 }}>
                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                </div>
                <p className={styles.emptyTitle}>Awaiting Detection</p>
                <p className={styles.emptyText}>
                  Upload a photo and hit "Run AI Detection" to identify waste objects.
                </p>
                <div className={styles.classGrid}>
                  {Object.entries(CLASS_META).map(([key, meta]) => (
                    <div key={key} className={styles.classChip}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: meta.color, display: 'inline-block', flexShrink: 0 }} />
                      <span>{meta.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step 1 right: spinner while detecting */}
            {detecting && (
              <div className={styles.spinnerState}>
                <div className={styles.spinner} />
                <p className={styles.spinnerText}>Analysing with YOLOv8m…</p>
                <p className={styles.spinnerSubtext}>Non-max suppression · bbox extraction · class mapping</p>
              </div>
            )}

            {/* Step 2 right: detection results + review form */}
            {step === 'review' && result && (
              <>
                {/* Detection results card */}
                <div className={styles.resultsCard}>
                  <div className={`${styles.summaryBanner} ${result.summary.total_objects === 0 ? styles.summaryClean : ''}`}>
                    <div className={styles.summaryCount}>{result.summary.total_objects}</div>
                    <div>
                      <div className={styles.summaryLabel}>
                        {result.summary.total_objects === 0 ? 'No Waste Detected' : `Object${result.summary.total_objects > 1 ? 's' : ''} Detected`}
                      </div>
                      <div className={styles.summarySubLabel}>
                        {result.summary.total_objects === 0
                          ? 'Image appears clean — you can still submit for admin review'
                          : `${Object.keys(classCounts || {}).length} class${Object.keys(classCounts || {}).length > 1 ? 'es' : ''} · avg ${Math.round(result.summary.avg_confidence * 100)}% confidence`}
                      </div>
                    </div>
                  </div>

                  {result.summary.total_objects > 0 && classCounts && (
                    <div className={styles.breakdownRow}>
                      {Object.entries(classCounts).map(([cls, cnt]) => {
                        const meta = CLASS_META[cls] || { color: 'var(--col-primary)', label: cls };
                        return (
                          <div key={cls} className={styles.pill} style={{ borderColor: meta.color + '50' }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, display: 'inline-block' }} />
                            <span style={{ color: meta.color }}>{meta.label}</span>
                            <span className={styles.pillCount}>{cnt}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {result.detections.length > 0 && (
                    <div className={styles.detList}>
                      <p className={styles.detTitle}>Detailed Results</p>
                      {result.detections.map((det, i) => {
                        const meta = CLASS_META[det.class_name] || { color: 'var(--col-primary)', label: det.class_name };
                        const pct = Math.round(det.confidence * 100);
                        return (
                          <div key={i} className={styles.detRow} style={{ animationDelay: `${i * 55}ms` }}>
                            <div className={styles.detLeft}>
                              <span className={styles.detIdx}>{i + 1}</span>
                              <span className={styles.detDot} style={{ background: meta.color }} />
                              <div>
                                <div className={styles.detClass}>{meta.label}</div>
                                <div className={styles.detRaw}>{det.class_name}</div>
                              </div>
                            </div>
                            <div className={styles.detRight}>
                              <div className={styles.confBar}>
                                <div className={styles.confFill} style={{ width: `${pct}%`, background: meta.color }} />
                              </div>
                              <div className={styles.confBadge} style={{ background: meta.color + '22', color: meta.color }}>
                                {pct}% · {confLabel(det.confidence)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {result.summary.total_objects === 0 && (
                    <p className={styles.noWasteText}>No waste objects detected. You can still submit for manual review.</p>
                  )}
                </div>

                {/* Review form */}
                <div className={styles.formCard}>
                  <p className={styles.formTitle}>Complete Your Report</p>

                  {/* Star rating */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Detection Quality <span style={{ color: 'var(--col-primary)' }}>*</span></label>
                    <div className={styles.ratingRow}>
                      {[1, 2, 3, 4, 5].map((v) => (
                        <button
                          key={v}
                          type="button"
                          className={styles.starBtn}
                          onMouseEnter={() => setHoveredStar(v)}
                          onMouseLeave={() => setHoveredStar(0)}
                          onClick={() => setDetectionRating(v)}
                          style={{ color: v <= (hoveredStar || detectionRating) ? 'var(--col-primary)' : 'var(--col-text-dim)' }}
                          aria-label={`${v} star`}
                        >★</button>
                      ))}
                      <span className={styles.ratingText}>
                        {detectionRating > 0 ? `${detectionRating}/5` : 'Required'}
                      </span>
                    </div>
                  </div>

                  {/* Severity */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Severity Level</label>
                    <div className={styles.severityGrid}>
                      {(['low', 'medium', 'high', 'critical'] as const).map((s) => (
                        <button
                          key={s}
                          className={styles.severityBtn}
                          onClick={() => setSeverity(s)}
                          style={{
                            borderColor: severity === s ? SEVERITY_COLOR[s] : undefined,
                            background:  severity === s ? SEVERITY_BG[s] : undefined,
                            color:       severity === s ? SEVERITY_COLOR[s] : undefined,
                          }}
                        >{s}</button>
                      ))}
                    </div>
                  </div>

                  {/* Description */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Description</label>
                    <textarea
                      className={styles.textarea}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the waste area, surroundings, or anything helpful…"
                      rows={3}
                    />
                  </div>

                  {/* AI feedback */}
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>AI Feedback (optional)</label>
                    <textarea
                      className={styles.textarea}
                      value={detectionFeedback}
                      onChange={(e) => setDetectionFeedback(e.target.value)}
                      placeholder="Was the detection accurate? Any missed or incorrect detections?"
                      rows={2}
                      maxLength={1000}
                    />
                  </div>

                  {submitError && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--col-primary)', padding: '8px 12px', background: 'rgba(201,169,110,0.1)', borderRadius: 6, border: '1px solid rgba(201,169,110,0.24)' }}>
                      {submitError}
                    </div>
                  )}

                  <div className={styles.actionRow}>
                    <button className={styles.btnGhost} onClick={reset}>Start Over</button>
                    <button
                      className={styles.btnPrimary}
                      onClick={handleSubmit}
                      disabled={submitting || detectionRating < 1 || !coords}
                    >
                      {submitting ? 'Submitting…' : 'Submit for Review →'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Step 3: Done ── */}
      {step === 'done' && (
        <div className={styles.doneWrap}>
          <div className={styles.doneIcon}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--col-primary)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h2 className={styles.doneTitle}>Report Submitted</h2>
          <p className={styles.doneDesc}>
            Your report is <strong>pending admin review</strong>. Once approved, it will appear
            on the community waste map for everyone to see.
          </p>
          {coords ? (
            <p className={styles.doneNote}>Location recorded — your report will be pinned on the map after approval.</p>
          ) : (
            <p className={styles.doneNote} style={{ color: 'rgba(201,169,110,0.8)' }}>Location is required for map pinning.</p>
          )}
          {reportId && (
            <p className={styles.doneId}>Report ID: {reportId}</p>
          )}
          <div className={styles.doneBtns}>
            <button className={styles.btnPrimary} style={{ flex: 'none' }} onClick={reset}>
              Submit Another
            </button>
            <Link href="/my-reports" className={styles.btnGhost}>
              View My Reports
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function gpsBannerStyle(variant: 'green' | 'amber' | 'muted'): React.CSSProperties {
  const v = {
    green: { bg: 'rgba(201,169,110,0.08)', border: 'rgba(201,169,110,0.22)', color: 'var(--col-primary)' },
    amber: { bg: 'rgba(201,169,110,0.08)', border: 'rgba(201,169,110,0.22)', color: 'var(--col-primary)' },
    muted: { bg: 'rgba(201,169,110,0.06)', border: 'rgba(201,169,110,0.18)', color: 'rgba(240,234,226,0.82)' },
  }[variant];
  return {
    display: 'flex', gap: 8, alignItems: 'center',
    padding: '8px 14px', borderRadius: 8,
    background: v.bg, border: `1px solid ${v.border}`,
    color: v.color, fontSize: '0.78rem',
  };
}
