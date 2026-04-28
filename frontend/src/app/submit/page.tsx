'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from './submit.module.css';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = '/api';

interface Detection {
  class_name: string;
  confidence: number;
  bbox_x?: number;
  bbox_y?: number;
  bbox_w?: number;
  bbox_h?: number;
}

function SubmitForm() {
  useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [severity, setSeverity] = useState<string>('medium');
  const [description, setDescription] = useState<string>('');
  const [detectionRating, setDetectionRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [detectionFeedback, setDetectionFeedback] = useState<string>('');
  const [step, setStep] = useState<'upload' | 'review' | 'done'>('upload');
  const [detectResult, setDetectResult] = useState<{
    image_url: string;
    summary: { total_objects: number; primary_class: string | null; avg_confidence: number };
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(selected));
    setStatus('');
    setDetections([]);
    setDetectResult(null);
    setStep('upload');
  };

  const handleDetect = async () => {
    if (!file) return;
    setLoading(true);
    setStatus('Running AI detection…');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_URL}/detect/`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Detection failed');
      setDetectResult(data);
      setDetections(data.detections || []);
      setStatus('');
      setStep('review');
    } catch (err) {
      setStatus(`Detection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!detectResult || !file) return;
    if (detectionRating < 1 || detectionRating > 5) {
      setStatus('Please rate AI detection from 1 to 5 stars before submitting.');
      return;
    }
    setLoading(true);
    setStatus('Saving report…');

    let latitude: number | null = null;
    let longitude: number | null = null;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 12000, enableHighAccuracy: true, maximumAge: 0 })
      );
      latitude = pos.coords.latitude;
      longitude = pos.coords.longitude;
    } catch {
      setStatus('Location access is required to submit a map-pinned report. Please enable location and try again.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        body: JSON.stringify({
          media_url: detectResult.image_url,
          media_type: 'image',
          original_filename: file.name,
          file_size_bytes: file.size,
          latitude: latitude!,
          longitude: longitude!,
          description: description || 'Waste spotted by WasteVision reporter',
          severity,
          total_objects: detectResult.summary.total_objects,
          primary_class: detectResult.summary.primary_class,
          avg_confidence: detectResult.summary.avg_confidence,
          detections,
          detection_rating: detectionRating,
          detection_feedback: detectionFeedback || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Submit failed');
      setSubmittedReportId(data.report_id ?? null);
      setStatus('');
      setStep('done');
    } catch (err) {
      setStatus(`Submit failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setDetections([]);
    setDetectResult(null);
    setStatus('');
    setSubmittedReportId(null);
    setDescription('');
    setSeverity('medium');
    setDetectionRating(0);
    setHoveredRating(0);
    setDetectionFeedback('');
    setStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const progressWidth = step === 'upload' ? '33%' : step === 'review' ? '66%' : '100%';

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        {/* Header */}
        <div className={styles.cardHeader}>
          <h1 className={styles.cardTitle}>Submit Field Report</h1>
          <p className={styles.cardStep}>
            {step === 'upload' && 'Step 1 of 3 — Upload image'}
            {step === 'review' && 'Step 2 of 3 — Review AI detections'}
            {step === 'done' && 'Step 3 of 3 — Done'}
          </p>
        </div>

        {/* Progress bar */}
        <div className={styles.progressBar}>
          <div className={styles.progressFill} style={{ width: progressWidth }} />
        </div>

        <div className={styles.cardBody}>

          {/* ── Step 1: Upload ───────────────────────────────────────── */}
          {step === 'upload' && (
            <>
              {!preview ? (
                <div
                  className={styles.dropZone}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className={styles.dropIcon}>📷</div>
                  <p className={styles.dropTitle}>Upload a waste photo</p>
                  <p className={styles.dropSub}>JPG, PNG, WEBP — max 20 MB</p>
                  <span className={styles.browseBtn}>Browse files</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className={styles.fileInput}
                    onChange={handleFileChange}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              ) : (
                <>
                  <img src={preview} alt="Preview" className={styles.previewImg} />
                  <div className={styles.btnRow}>
                    <button className={styles.secondaryBtn} onClick={reset}>Clear</button>
                    <button className={styles.primaryBtn} onClick={handleDetect} disabled={loading}>
                      {loading ? 'Detecting…' : 'Run AI Detection'}
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── Step 2: Review ───────────────────────────────────────── */}
          {step === 'review' && detectResult && (
            <>
              <img src={preview!} alt="Upload" className={styles.previewImg} />

              <div className={styles.detectionsBox}>
                <p className={styles.detectionsTitle}>AI Detection Results</p>
                <p className={styles.summaryLine}>
                  <strong>{detectResult.summary.total_objects}</strong>{' '}
                  object{detectResult.summary.total_objects !== 1 ? 's' : ''} detected
                  {detectResult.summary.primary_class && (
                    <> — primary: <strong>{detectResult.summary.primary_class.replace(/_/g, ' ')}</strong></>
                  )}
                </p>
                {detections.slice(0, 6).map((d, i) => (
                  <div key={i} className={styles.detectionRow}>
                    <span className={styles.detectionClass}>{d.class_name.replace(/_/g, ' ')}</span>
                    <span className={styles.detectionConf}>{Math.round(d.confidence * 100)}%</span>
                  </div>
                ))}
              </div>

              <div>
                <label className={styles.label}>How accurate was the detection?</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  {[1, 2, 3, 4, 5].map((value) => {
                    const active = value <= (hoveredRating || detectionRating);
                    return (
                      <button
                        key={value}
                        type="button"
                        onMouseEnter={() => setHoveredRating(value)}
                        onMouseLeave={() => setHoveredRating(0)}
                        onClick={() => setDetectionRating(value)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          fontSize: '1.55rem',
                          lineHeight: 1,
                          color: active ? '#fbbf24' : 'var(--col-text-dim)',
                          padding: 0,
                        }}
                        aria-label={`Rate ${value} star${value > 1 ? 's' : ''}`}
                        title={`${value} star${value > 1 ? 's' : ''}`}
                      >
                        ★
                      </button>
                    );
                  })}
                  <span style={{ color: 'var(--col-text-muted)', fontSize: '0.8rem' }}>
                    {detectionRating > 0 ? `${detectionRating}/5` : 'Required'}
                  </span>
                </div>
              </div>

              <div>
                <label className={styles.label}>Description (optional)</label>
                <textarea
                  className={styles.textarea}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the waste area…"
                  rows={3}
                />
              </div>

              <div>
                <label className={styles.label}>Detection feedback (optional)</label>
                <textarea
                  className={styles.textarea}
                  value={detectionFeedback}
                  onChange={(e) => setDetectionFeedback(e.target.value)}
                  placeholder="How was the AI detection?"
                  rows={3}
                  maxLength={1000}
                />
              </div>

              <div>
                <label className={styles.label}>Severity level</label>
                <div className={styles.severityGrid}>
                  {(['low', 'medium', 'high', 'critical'] as const).map((s) => (
                    <button
                      key={s}
                      className={`${styles.severityBtn} ${severity === s ? styles.severityBtnActive : ''}`}
                      onClick={() => setSeverity(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.btnRow}>
                <button className={styles.secondaryBtn} onClick={reset}>Start Over</button>
                <button className={styles.primaryBtn} onClick={handleSubmit} disabled={loading || detectionRating < 1}>
                  {loading ? 'Submitting…' : 'Submit Report'}
                </button>
              </div>
            </>
          )}

          {/* ── Step 3: Done ─────────────────────────────────────────── */}
          {step === 'done' && (
            <div className={styles.doneWrap}>
              <div className={styles.doneIcon}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--col-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <p className={styles.doneTitle}>Report submitted!</p>
              <p className={styles.doneSub}>
                Thanks for submitting. Your report and star rating were saved successfully.
              </p>
              <Link href="/my-reports" className={styles.feedbackLink}>
                View My Reports →
              </Link>
              <button className={styles.anotherBtn} onClick={reset}>
                Submit another report
              </button>
            </div>
          )}

          {/* Status / error */}
          {status && (
            <div className={`${styles.statusMsg} ${status.toLowerCase().includes('fail') || status.toLowerCase().includes('error') ? styles.statusError : ''}`}>
              {status}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SubmitPage() {
  return (
    <ProtectedRoute roles={['reporter', 'admin']}>
      <SubmitForm />
    </ProtectedRoute>
  );
}
