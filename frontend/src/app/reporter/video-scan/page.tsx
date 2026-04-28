'use client';

import { useState, useRef, useCallback, DragEvent } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';
import styles from './video-scan.module.css';

const API_URL = '/api';

interface FrameResult {
  frame_index: number;
  detections: { class_name: string; confidence: number }[];
  total_objects: number;
}

interface VideoAnalysis {
  frames_analyzed: number;
  frames_with_waste: number;
  total_objects_across_frames: number;
  primary_class: string | null;
  avg_confidence: number;
  class_counts: Record<string, number>;
}

interface VideoResult {
  file_id: string;
  video_url: string;
  thumbnail_url: string;
  video_metadata: {
    duration_sec: number;
    fps: number;
    width: number;
    height: number;
  };
  analysis: VideoAnalysis;
  frame_results: FrameResult[];
  detections: { class_name: string; confidence: number }[];
}

const CLASS_META: Record<string, { color: string; label: string }> = {
  general_waste: { color: '#f59e0b', label: 'General Waste' },
  plastic_bag: { color: '#ef4444', label: 'Plastic Bag' },
  plastic_bottle: { color: '#3b82f6', label: 'Plastic Bottle' },
};

function VideoScanContent() {
  const [dragOver, setDragOver] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VideoResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [maxFrames, setMaxFrames] = useState(20);
  const [intervalSec, setIntervalSec] = useState(1.0);

  // Submit report state
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [detectionRating, setDetectionRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [detectionFeedback, setDetectionFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback((f: File) => {
    if (!f.type.startsWith('video/')) {
      setError('Please upload a valid video file (MP4, MOV, AVI, WEBM, MKV).');
      return;
    }
    if (f.size > 100 * 1024 * 1024) {
      setError('Video too large. Maximum size is 100 MB.');
      return;
    }
    setError(null);
    setResult(null);
    setSubmitSuccess('');
    setFile(f);
    setFileName(f.name);
    setVideoUrl(URL.createObjectURL(f));
  }, []);

  const analyze = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('max_frames', String(maxFrames));
    formData.append('interval_sec', String(intervalSec));

    try {
      const res = await fetch(`${API_URL}/detect/video/`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Server error ${res.status}`);
      }
      const data: VideoResult = await res.json();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const submitReport = async () => {
    if (!result || !file) return;
    if (detectionRating < 1) {
      setError('Please rate the AI detection accuracy (1–5 stars) before submitting.');
      return;
    }
    setSubmitting(true);
    setError(null);

    let latitude = 12.9716;
    let longitude = 77.5946;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 })
      );
      latitude = pos.coords.latitude;
      longitude = pos.coords.longitude;
    } catch { /* GPS not available */ }

    const payload = {
      media_url: result.video_url,
      thumbnail_url: result.thumbnail_url,
      media_type: 'video',
      original_filename: file.name,
      file_size_bytes: file.size,
      latitude,
      longitude,
      description: description || 'Drone/camera video scan by WasteVision reporter',
      severity,
      total_objects: result.analysis.total_objects_across_frames,
      primary_class: result.analysis.primary_class,
      avg_confidence: result.analysis.avg_confidence,
      detection_rating: detectionRating,
      detection_feedback: detectionFeedback || null,
      detections: result.detections.map((d) => ({
        class_name: d.class_name,
        confidence: d.confidence,
      })),
    };

    try {
      const res = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        // Pydantic 422 returns detail as array — serialize it properly
        const detail = Array.isArray(data.detail)
          ? data.detail.map((e: { loc?: string[]; msg?: string }) => `${(e.loc || []).slice(-1)[0] || 'field'}: ${e.msg}`).join(', ')
          : (data.detail || 'Submit failed');
        throw new Error(detail);
      }
      setSubmittedReportId(data.report_id ?? null);
      setSubmitSuccess('Report submitted successfully!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) processFile(e.dataTransfer.files[0]);
  };

  const reset = () => {
    setVideoUrl(null);
    setResult(null);
    setError(null);
    setFileName(null);
    setFile(null);
    setDescription('');
    setSeverity('medium');
    setDetectionRating(0);
    setHoveredRating(0);
    setDetectionFeedback('');
    setSubmitSuccess('');
    setSubmittedReportId(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const a = result?.analysis;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>Video Scan Analysis</h1>
          <p className={styles.subtitle}>
            Upload drone or camera footage to detect waste across multiple frames.
          </p>
        </div>
        <span className={styles.headerBadge}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" />
          </svg>
          AI Video Detection
        </span>
      </div>

      <div className={styles.content}>
        {/* Left column — Upload + Preview */}
        <div className={styles.uploadCol}>
          {!videoUrl ? (
            <div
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
                <div className={styles.dropIcon}>
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="23 7 16 12 23 17 23 7" />
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                  </svg>
                </div>
                <p className={styles.dropTitle}>Drop your video here</p>
                <p className={styles.dropSub}>or click to browse files</p>
                <div className={styles.dropFormats}>
                  {['MP4', 'MOV', 'AVI', 'WEBM', 'MKV'].map((f) => (
                    <span key={f} className={styles.dropFormat}>{f}</span>
                  ))}
                </div>
                <p className={styles.dropLimit}>Max file size: 100 MB</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="video/*"
                style={{ display: 'none' }}
                onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])}
              />
            </div>
          ) : (
            <div className={styles.previewCard}>
              <video
                src={videoUrl}
                controls
                className={styles.previewVideo}
              />
              <div className={styles.previewMeta}>
                <span className={styles.previewFileName}>{fileName}</span>
                <button className={styles.resetBtn} onClick={reset}>New Video</button>
              </div>

              {/* Video metadata from analysis */}
              {result?.video_metadata && (
                <div className={styles.metaRow}>
                  <div className={styles.metaItem}>
                    <span className={styles.metaLabel}>Duration</span>
                    <span className={styles.metaValue}>{result.video_metadata.duration_sec.toFixed(1)}s</span>
                  </div>
                  <div className={styles.metaItem}>
                    <span className={styles.metaLabel}>FPS</span>
                    <span className={styles.metaValue}>{result.video_metadata.fps}</span>
                  </div>
                  <div className={styles.metaItem}>
                    <span className={styles.metaLabel}>Resolution</span>
                    <span className={styles.metaValue}>{result.video_metadata.width}x{result.video_metadata.height}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Analysis settings */}
          {videoUrl && !result && !loading && (
            <div className={styles.settingsRow}>
              <div className={styles.settingGroup}>
                <label className={styles.settingLabel}>Max Frames</label>
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={maxFrames}
                  onChange={(e) => setMaxFrames(Number(e.target.value))}
                  className={styles.settingInput}
                />
              </div>
              <div className={styles.settingGroup}>
                <label className={styles.settingLabel}>Interval (sec)</label>
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={intervalSec}
                  onChange={(e) => setIntervalSec(Number(e.target.value))}
                  className={styles.settingInput}
                />
              </div>
              <button onClick={analyze} className={styles.analyzeBtn}>
                Analyze Video
              </button>
            </div>
          )}

          {/* Progress */}
          {loading && (
            <div className={styles.progressBar}>
              <p className={styles.progressText}>Extracting frames and running AI detection...</p>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: '60%' }} />
              </div>
              <p className={styles.progressText}>This may take a moment for longer videos</p>
            </div>
          )}

          {error && (
            <div className={styles.errorBox}>
              <span>!</span> {error}
              <button className={styles.errorClose} onClick={() => setError(null)}>x</button>
            </div>
          )}
        </div>

        {/* Right column — Results */}
        <div className={styles.resultsCol}>
          {!result && !loading && (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>
              <p className={styles.emptyTitle}>Awaiting Video Analysis</p>
              <p className={styles.emptyText}>
                Upload drone or camera footage. The AI will extract frames at regular intervals
                and detect waste objects in each frame.
              </p>
            </div>
          )}

          {result && a && (
            <>
              {/* Summary */}
              <div className={styles.resultsCard}>
                <div className={`${styles.summaryBanner} ${a.total_objects_across_frames === 0 ? styles.summaryClean : ''}`}>
                  <div className={styles.summaryCount}>
                    {a.total_objects_across_frames}
                  </div>
                  <div>
                    <div className={styles.summaryLabel}>
                      {a.total_objects_across_frames === 0
                        ? 'No Waste Detected'
                        : `Object${a.total_objects_across_frames > 1 ? 's' : ''} Detected`}
                    </div>
                    <div className={styles.summarySubLabel}>
                      {a.total_objects_across_frames === 0
                        ? 'Video appears clean'
                        : `${Object.keys(a.class_counts).length} unique categor${Object.keys(a.class_counts).length > 1 ? 'ies' : 'y'}`}
                    </div>
                  </div>
                </div>

                {/* Class breakdown */}
                {Object.keys(a.class_counts).length > 0 && (
                  <div className={styles.breakdownRow}>
                    {Object.entries(a.class_counts).map(([cls, cnt]) => {
                      const meta = CLASS_META[cls] || { color: '#1a56db', label: cls };
                      return (
                        <div key={cls} className={styles.breakdownPill} style={{ borderColor: meta.color + '50' }}>
                          <span style={{
                            width: '8px', height: '8px', borderRadius: '50%',
                            background: meta.color, display: 'inline-block',
                          }} />
                          <span style={{ color: meta.color }}>{meta.label}</span>
                          <span className={styles.breakdownCount}>{cnt}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Frame stats */}
                <div className={styles.frameStats}>
                  <span className={styles.frameStatValue}>{a.frames_analyzed}</span> frames analyzed,{' '}
                  <span className={styles.frameStatValue}>{a.frames_with_waste}</span> contained waste
                  {a.avg_confidence > 0 && (
                    <> — avg confidence: <span className={styles.frameStatValue}>{Math.round(a.avg_confidence * 100)}%</span></>
                  )}
                </div>
              </div>

              {/* Submit Report */}
              {!submitSuccess ? (
                <div className={styles.submitSection}>
                  <p className={styles.submitTitle}>Submit as Field Report</p>

                  {/* Star rating */}
                  <div style={{ marginBottom: 14 }}>
                    <p className={styles.settingLabel} style={{ marginBottom: 6 }}>
                      How accurate was the AI detection? <span style={{ color: '#ef4444' }}>*</span>
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                              border: 'none', background: 'transparent', cursor: 'pointer',
                              fontSize: '1.6rem', lineHeight: 1, padding: 0,
                              color: active ? '#fbbf24' : 'var(--col-text-dim)',
                              transition: 'color 0.1s',
                            }}
                            aria-label={`Rate ${value} star${value > 1 ? 's' : ''}`}
                          >★</button>
                        );
                      })}
                      <span style={{ fontSize: '0.78rem', color: 'var(--col-text-muted)', marginLeft: 4 }}>
                        {detectionRating > 0 ? `${detectionRating}/5` : 'Required'}
                      </span>
                    </div>
                  </div>

                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the area surveyed, conditions, etc."
                    rows={3}
                    className={styles.textArea}
                  />

                  <div style={{ marginTop: 10 }}>
                    <p className={styles.settingLabel} style={{ marginBottom: 6 }}>Detection feedback (optional)</p>
                    <textarea
                      value={detectionFeedback}
                      onChange={(e) => setDetectionFeedback(e.target.value)}
                      placeholder="Any comments on detection quality?"
                      rows={2}
                      className={styles.textArea}
                      maxLength={1000}
                    />
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <p className={styles.settingLabel} style={{ marginBottom: '6px' }}>Severity</p>
                    <div className={styles.severityRow}>
                      {['low', 'medium', 'high', 'critical'].map((s) => (
                        <button
                          key={s}
                          onClick={() => setSeverity(s)}
                          className={`${styles.severityBtn} ${severity === s ? styles.severityBtnActive : ''}`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={submitReport}
                    disabled={submitting || detectionRating < 1}
                    className={styles.submitBtn}
                    style={{ marginTop: 14, opacity: detectionRating < 1 ? 0.5 : 1 }}
                  >
                    {submitting ? 'Submitting…' : 'Submit Report'}
                  </button>
                </div>
              ) : (
                <div className={styles.successBox}>
                  <div style={{
                    width: '48px', height: '48px', borderRadius: '50%',
                    background: 'rgba(6,214,160,0.12)', border: '1px solid rgba(6,214,160,0.3)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    margin: '0 auto 12px',
                  }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--col-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <p className={styles.successText}>{submitSuccess}</p>
                  <p className={styles.successSub}>
                    Your report has been submitted and pinned on the map.
                  </p>
                  {submittedReportId && (
                    <a
                      href="/reporter/my-reports"
                      style={{
                        display: 'inline-block', marginBottom: 10, padding: '9px 22px',
                        background: 'var(--col-accent)', color: '#fff', borderRadius: 8,
                        fontWeight: 700, fontSize: '0.88rem', textDecoration: 'none',
                      }}
                    >
                      View My Reports →
                    </a>
                  )}
                  <button onClick={reset} className={styles.submitBtn} style={{ background: 'transparent', border: '1px solid var(--col-border)', color: 'var(--col-text-muted)' }}>
                    Scan Another Video
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VideoScanPage() {
  return <VideoScanContent />;
}
