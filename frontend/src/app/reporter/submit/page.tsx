'use client';

import { useState, useRef, useEffect } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';

const API_URL = '/api';

interface Detection {
  class_name: string;
  confidence: number;
}

const SEVERITY_COLORS: Record<string, string> = {
  low:      'rgba(34,197,94,0.15)',
  medium:   'rgba(217,119,6,0.15)',
  high:     'rgba(249,115,22,0.15)',
  critical: 'rgba(220,38,38,0.15)',
};
const SEVERITY_TEXT: Record<string, string> = {
  low: '#4ade80', medium: '#fbbf24', high: '#fb923c', critical: '#f87171',
};

const CLASS_LABEL: Record<string, string> = {
  general_waste: 'General Waste',
  plastic_bag:   'Plastic Bag',
  plastic_bottle:'Plastic Bottle',
};

export default function SubmitPage() {
  const [file, setFile]               = useState<File | null>(null);
  const [preview, setPreview]         = useState<string | null>(null);
  const [loading, setLoading]         = useState(false);
  const [status, setStatus]           = useState('');
  const [success, setSuccess]         = useState('');
  const [detections, setDetections]   = useState<Detection[]>([]);
  const [severity, setSeverity]       = useState('medium');
  const [description, setDescription] = useState('');
  const [detectionRating, setDetectionRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [detectionFeedback, setDetectionFeedback] = useState('');
  const [step, setStep]               = useState<'upload'|'review'|'done'>('upload');
  const [detectResult, setDetectResult] = useState<{
    image_url: string;
    summary: { total_objects: number; primary_class: string | null; avg_confidence: number };
  } | null>(null);
  const [coords, setCoords]           = useState<{ lat: number; lng: number } | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [locationError, setLocationError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Acquire highest-accuracy location on mount using watchPosition.
  // watchPosition keeps refining the position as the GPS locks in —
  // we stop watching once accuracy is ≤ 20 m, or after 15 s take the best we have.
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser. Cannot submit without a location.');
      return;
    }

    let watchId: number | null = null;
    let bestAccuracy = Infinity;
    let settled = false;

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    // After 15 s, stop refining and keep whatever best position we have
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        stopWatch();
      }
    }, 15000);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        // Keep updating with the most accurate fix
        if (accuracy < bestAccuracy) {
          bestAccuracy = accuracy;
          setCoords({ lat: latitude, lng: longitude });
          setLocationAccuracy(Math.round(accuracy));
          setLocationError('');
        }
        // Stop once accuracy is within 20 m (good GPS fix)
        if (accuracy <= 20 && !settled) {
          settled = true;
          clearTimeout(timeout);
          stopWatch();
        }
      },
      (err) => {
        clearTimeout(timeout);
        stopWatch();
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Please allow location access in your browser settings to submit a report.');
        } else {
          setLocationError('Unable to determine your location. Please check device GPS or browser settings.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );

    return () => {
      clearTimeout(timeout);
      stopWatch();
    };
  }, []);

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { setStatus('File too large. Maximum size is 20MB.'); return; }
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setStatus(''); setDetections([]); setDetectResult(null); setStep('upload');
  };

  const handleDetect = async () => {
    if (!file) return;
    setLoading(true); setStatus('Running AI detection…');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/detect/`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Detection failed');
      setDetectResult(data);
      setDetections(data.detections || []);
      setStatus(''); setStep('review');
    } catch (err: unknown) {
      setStatus(`Detection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally { setLoading(false); }
  };

  const handleSubmit = async () => {
    if (!detectResult || !file) return;
    if (detectionRating < 1 || detectionRating > 5) {
      setStatus('Please rate AI detection from 1 to 5 stars before submitting.');
      return;
    }
    if (!coords) {
      setStatus('Cannot submit: your location could not be determined. Please allow location access and try again.');
      return;
    }
    setLoading(true); setStatus('Saving report…');
    const { lat: latitude, lng: longitude } = coords;
    try {
      const res = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() || '' },
        credentials: 'include',
        body: JSON.stringify({
          media_url: detectResult.image_url, media_type: 'image',
          original_filename: file.name, file_size_bytes: file.size,
          latitude, longitude,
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
      setSuccess(`Report submitted! ID: ${data.report_id}`);
      setStatus(''); setStep('done');
    } catch (err: unknown) {
      setStatus(`Submit failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally { setLoading(false); }
  };

  const reset = () => {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null); setDetections([]); setDetectResult(null);
    setStatus(''); setSuccess(''); setDescription(''); setSeverity('medium');
    setDetectionRating(0); setHoveredRating(0); setDetectionFeedback('');
    setStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div style={{ padding: 'clamp(24px, 3vw, 36px)', width: '100%', maxWidth: 1160, boxSizing: 'border-box' }}>
      {/* Page header */}
      <div style={{ marginBottom: 26 }}>
        <h1 style={{ fontSize: 'clamp(1.55rem, 2.6vw, 2rem)', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 6 }}>
          Submit Field Report
        </h1>
        <p style={{ fontSize: '0.86rem', color: 'var(--col-text-muted)' }}>
          {step === 'upload' && 'Step 1 of 3 — Upload an image'}
          {step === 'review' && 'Step 2 of 3 — Review AI detections & add details'}
          {step === 'done'   && 'Step 3 of 3 — Report submitted'}
        </p>
      </div>

      {/* Location status banner */}
      {locationError ? (
        <div style={{
          marginBottom: 22, padding: '12px 16px', borderRadius: 8,
          background: 'rgba(220,38,38,0.09)', border: '1px solid rgba(220,38,38,0.25)',
          color: '#f87171', fontSize: '0.8rem', display: 'flex', gap: 8, alignItems: 'flex-start',
        }}>
          <span style={{ fontWeight: 700, lineHeight: 1.4 }}>✕</span>
          <span>{locationError}</span>
        </div>
      ) : coords ? (
        <div style={{
          marginBottom: 22, padding: '10px 16px', borderRadius: 8,
          background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)',
          color: '#4ade80', fontSize: '0.78rem', display: 'flex', gap: 8, alignItems: 'center',
        }}>
          <span>✓</span>
          <span>
            Location locked — {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
            {locationAccuracy !== null && (
              <span style={{ marginLeft: 8, opacity: 0.7, color: locationAccuracy <= 20 ? '#4ade80' : '#fbbf24' }}>
                (±{locationAccuracy} m{locationAccuracy <= 20 ? ' · high accuracy' : ' · refining…'})
              </span>
            )}
          </span>
        </div>
      ) : (
        <div style={{
          marginBottom: 22, padding: '10px 16px', borderRadius: 8,
          background: 'rgba(255,255,255,0.03)', border: '1px solid var(--col-border)',
          color: 'var(--col-text-muted)', fontSize: '0.78rem', display: 'flex', gap: 8, alignItems: 'center',
        }}>
          <span style={{ opacity: 0.6 }}>⏳</span>
          <span>Acquiring your location…</span>
        </div>
      )}

      {/* Step indicator */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 30 }}>
        {(['upload','review','done'] as const).map((s, i) => (
          <div key={s} style={{
            height: 4, flex: 1, borderRadius: 99,
            background: i <= ['upload','review','done'].indexOf(step)
              ? 'var(--col-primary)' : 'var(--col-border)',
            transition: 'background 0.3s',
          }} />
        ))}
      </div>

      {/* ── Step 1: Upload ── */}
      {step === 'upload' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {!preview ? (
            <label style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 14, padding: 'clamp(52px, 8vw, 96px) 26px',
              border: '1px dashed rgba(255,255,255,0.15)', borderRadius: 10,
              background: 'var(--col-card)', cursor: 'pointer',
              transition: 'border-color 0.15s, background 0.15s',
            }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--col-primary)'; (e.currentTarget as HTMLElement).style.background = 'var(--col-primary-dim)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.15)'; (e.currentTarget as HTMLElement).style.background = 'var(--col-card)'; }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--col-text-dim)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--col-text)', marginBottom: 4 }}>Click to upload an image</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--col-text-dim)' }}>JPG, PNG, WEBP up to 20MB</div>
                <div style={{ fontSize: '0.72rem', color: 'rgba(251,191,36,0.7)', marginTop: 6 }}>
                  Use real field photos only — screenshots or web images give inaccurate results
                </div>
              </div>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} style={{ display: 'none' }} />
            </label>
          ) : (
            <>
              <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--col-border)' }}>
                <img src={preview} alt="Preview" style={{ width: '100%', display: 'block', maxHeight: 460, objectFit: 'cover' }} />
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--col-text-dim)' }}>{file?.name}</div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={reset} style={{ ...btnGhost, flex: 1 }}>Clear</button>
                <button
                  onClick={handleDetect}
                  disabled={loading || !!locationError || !coords}
                  style={{ ...btnPrimary, opacity: (loading || !!locationError || !coords) ? 0.5 : 1 }}
                  title={locationError || (!coords ? 'Waiting for location…' : undefined)}
                >
                  {loading ? 'Detecting…' : !coords && !locationError ? 'Getting location…' : 'Run AI Detection →'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Step 2: Review ── */}
      {step === 'review' && detectResult && (
        <div style={{ display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--col-border)' }}>
              <img src={preview!} alt="Uploaded" style={{ width: '100%', display: 'block', maxHeight: 360, objectFit: 'cover' }} />
            </div>

            {/* Detection results box */}
            <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 10, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)' }}>AI Detection Results</span>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--col-primary)' }}>
                  {detectResult.summary.total_objects} object{detectResult.summary.total_objects !== 1 ? 's' : ''} detected
                </span>
              </div>
              {detections.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--col-text-dim)' }}>No waste detected in this image.</p>
              ) : (
                <>
                  {detectResult.summary.avg_confidence < 0.6 && (
                    <div style={{
                      marginBottom: 10, padding: '9px 12px', borderRadius: 8,
                      background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)',
                      display: 'flex', gap: 8, alignItems: 'flex-start',
                    }}>
                      <span style={{ color: '#fbbf24', fontSize: '0.8rem', lineHeight: 1 }}>⚠</span>
                      <span style={{ fontSize: '0.76rem', color: '#fbbf24', lineHeight: 1.5 }}>
                        Low confidence detections. Make sure you are uploading a real photo of waste — screenshots, illustrations, or clean environments may trigger false results. Review detections carefully before submitting.
                      </span>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {detections.slice(0, 6).map((d, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '0.82rem', color: 'var(--col-text)' }}>{CLASS_LABEL[d.class_name] || d.class_name.replace(/_/g, ' ')}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 80, height: 5, borderRadius: 99, background: 'var(--col-border)', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.round(d.confidence * 100)}%`, height: '100%', background: d.confidence >= 0.6 ? 'var(--col-primary)' : '#f59e0b', borderRadius: 99 }} />
                          </div>
                          <span style={{ fontSize: '0.74rem', color: 'var(--col-text-muted)', minWidth: 34, textAlign: 'right' }}>{Math.round(d.confidence * 100)}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 10, padding: '16px 18px' }}>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 8 }}>
                Detection Quality (Required)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
                        fontSize: '1.8rem',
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
                <span style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)' }}>
                  {detectionRating > 0 ? `${detectionRating}/5` : 'Select rating'}
                </span>
              </div>
            </div>

            {/* Description */}
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 6 }}>
                Description (optional)
              </label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe the waste area…"
                rows={4}
                style={{
                  width: '100%', padding: '12px 14px', borderRadius: 8,
                  background: 'rgba(255,255,255,0.04)', border: '1px solid var(--col-border)',
                  color: 'var(--col-text)', fontSize: '0.84rem', fontFamily: 'inherit',
                  resize: 'vertical', outline: 'none', boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 6 }}>
                Detection Feedback (optional)
              </label>
              <textarea
                value={detectionFeedback}
                onChange={e => setDetectionFeedback(e.target.value)}
                placeholder="How was the AI detection?"
                rows={4}
                maxLength={1000}
                style={{
                  width: '100%', padding: '12px 14px', borderRadius: 8,
                  background: 'rgba(255,255,255,0.04)', border: '1px solid var(--col-border)',
                  color: 'var(--col-text)', fontSize: '0.84rem', fontFamily: 'inherit',
                  resize: 'vertical', outline: 'none', boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Severity */}
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 8 }}>
                Severity Level
              </label>
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}>
                {(['low','medium','high','critical'] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setSeverity(s)}
                    style={{
                      padding: '10px 8px', borderRadius: 8, border: '1px solid',
                      borderColor: severity === s ? SEVERITY_TEXT[s] : 'var(--col-border)',
                      background: severity === s ? SEVERITY_COLORS[s] : 'transparent',
                      color: severity === s ? SEVERITY_TEXT[s] : 'var(--col-text-muted)',
                      fontSize: '0.76rem', fontWeight: 600, textTransform: 'capitalize',
                      cursor: 'pointer', transition: 'all 0.15s',
                    }}
                  >{s}</button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={reset} style={{ ...btnGhost, flex: 1 }}>Start Over</button>
              <button onClick={handleSubmit} disabled={loading || detectionRating < 1} style={{ ...btnPrimary, opacity: (loading || detectionRating < 1) ? 0.6 : 1 }}>
                {loading ? 'Submitting…' : 'Submit Report →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Step 3: Done ── */}
      {step === 'done' && (
        <div style={{ textAlign: 'center', padding: '52px 30px', maxWidth: 760, margin: '0 auto', border: '1px solid var(--col-border)', borderRadius: 10, background: 'var(--col-card)' }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <p style={{ fontSize: '1rem', fontWeight: 600, color: '#4ade80', marginBottom: 8 }}>Report Submitted</p>
          <p style={{ fontSize: '0.82rem', color: 'var(--col-text-muted)', lineHeight: 1.6, marginBottom: 8 }}>{success}</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--col-text-dim)', marginBottom: 28 }}>
            Thank you for helping keep the environment clean.
          </p>
          <button onClick={reset} style={btnPrimary}>Submit Another Report</button>
        </div>
      )}

      {/* Status / error */}
      {status && (
        <div style={{
          marginTop: 14, padding: '10px 14px', borderRadius: 6,
          background: status.includes('failed') || status.includes('Error') ? 'rgba(220,38,38,0.09)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${status.includes('failed') || status.includes('Error') ? 'rgba(220,38,38,0.2)' : 'var(--col-border)'}`,
          color: status.includes('failed') || status.includes('Error') ? '#f87171' : 'var(--col-text-muted)',
          fontSize: '0.82rem',
        }}>
          {status}
        </div>
      )}
    </div>
  );
}

const btnPrimary: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  justifyContent: 'center',
  padding: '10px 20px', borderRadius: 8, border: 'none',
  background: 'var(--col-primary)', color: '#fff',
  fontSize: '0.84rem', fontWeight: 600, fontFamily: 'inherit',
  cursor: 'pointer', flex: 1, minHeight: 42,
};

const btnGhost: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  justifyContent: 'center',
  padding: '10px 18px', borderRadius: 8,
  border: '1px solid var(--col-border)', background: 'transparent',
  color: 'var(--col-text-muted)', fontSize: '0.84rem', fontWeight: 500,
  fontFamily: 'inherit', cursor: 'pointer', minHeight: 42,
};
