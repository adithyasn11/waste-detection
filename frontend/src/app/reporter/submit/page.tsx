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
  const [step, setStep]               = useState<'upload'|'review'|'done'>('upload');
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
    setLoading(true); setStatus('Saving report…');
    let latitude = 12.9716, longitude = 77.5946;
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 })
      );
      latitude = pos.coords.latitude; longitude = pos.coords.longitude;
    } catch { /* use default */ }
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
    setStatus(''); setSuccess(''); setDescription(''); setSeverity('medium'); setStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div style={{ padding: '32px 36px', maxWidth: 680 }}>
      {/* Page header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--col-text)', letterSpacing: '-0.02em', marginBottom: 4 }}>
          Submit Field Report
        </h1>
        <p style={{ fontSize: '0.8rem', color: 'var(--col-text-muted)' }}>
          {step === 'upload' && 'Step 1 of 3 — Upload an image'}
          {step === 'review' && 'Step 2 of 3 — Review AI detections & add details'}
          {step === 'done'   && 'Step 3 of 3 — Report submitted'}
        </p>
      </div>

      {/* Step indicator */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 28 }}>
        {(['upload','review','done'] as const).map((s, i) => (
          <div key={s} style={{
            height: 3, flex: 1, borderRadius: 2,
            background: i <= ['upload','review','done'].indexOf(step)
              ? 'var(--col-primary)' : 'var(--col-border)',
            transition: 'background 0.3s',
          }} />
        ))}
      </div>

      {/* ── Step 1: Upload ── */}
      {step === 'upload' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!preview ? (
            <label style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 12, padding: '48px 24px',
              border: '1px dashed rgba(255,255,255,0.15)', borderRadius: 8,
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
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} style={{ display: 'none' }} />
            </label>
          ) : (
            <>
              <div style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid var(--col-border)' }}>
                <img src={preview} alt="Preview" style={{ width: '100%', display: 'block', maxHeight: 340, objectFit: 'cover' }} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--col-text-dim)' }}>{file?.name}</div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={reset} style={btnGhost}>Clear</button>
                <button onClick={handleDetect} disabled={loading} style={btnPrimary}>
                  {loading ? 'Detecting…' : 'Run AI Detection →'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Step 2: Review ── */}
      {step === 'review' && detectResult && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid var(--col-border)' }}>
            <img src={preview!} alt="Uploaded" style={{ width: '100%', display: 'block', maxHeight: 280, objectFit: 'cover' }} />
          </div>

          {/* Detection results box */}
          <div style={{ background: 'var(--col-card)', border: '1px solid var(--col-border)', borderRadius: 8, padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)' }}>AI Detection Results</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--col-primary)' }}>
                {detectResult.summary.total_objects} object{detectResult.summary.total_objects !== 1 ? 's' : ''} detected
              </span>
            </div>
            {detections.length === 0 ? (
              <p style={{ fontSize: '0.8rem', color: 'var(--col-text-dim)' }}>No waste detected in this image.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {detections.slice(0, 6).map((d, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--col-text)' }}>{CLASS_LABEL[d.class_name] || d.class_name.replace(/_/g, ' ')}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 60, height: 4, borderRadius: 2, background: 'var(--col-border)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.round(d.confidence * 100)}%`, height: '100%', background: 'var(--col-primary)', borderRadius: 2 }} />
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', minWidth: 30, textAlign: 'right' }}>{Math.round(d.confidence * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
              rows={3}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 6,
                background: 'rgba(255,255,255,0.04)', border: '1px solid var(--col-border)',
                color: 'var(--col-text)', fontSize: '0.83rem', fontFamily: 'inherit',
                resize: 'vertical', outline: 'none', boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Severity */}
          <div>
            <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--col-text-muted)', marginBottom: 8 }}>
              Severity Level
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['low','medium','high','critical'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setSeverity(s)}
                  style={{
                    flex: 1, padding: '8px 4px', borderRadius: 6, border: '1px solid',
                    borderColor: severity === s ? SEVERITY_TEXT[s] : 'var(--col-border)',
                    background: severity === s ? SEVERITY_COLORS[s] : 'transparent',
                    color: severity === s ? SEVERITY_TEXT[s] : 'var(--col-text-muted)',
                    fontSize: '0.75rem', fontWeight: 600, textTransform: 'capitalize',
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >{s}</button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={reset} style={btnGhost}>Start Over</button>
            <button onClick={handleSubmit} disabled={loading} style={btnPrimary}>
              {loading ? 'Submitting…' : 'Submit Report →'}
            </button>
          </div>
        </div>
      )}

      {/* ── Step 3: Done ── */}
      {step === 'done' && (
        <div style={{ textAlign: 'center', padding: '40px 24px' }}>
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
            Pending admin review. Thank you for helping keep the environment clean.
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
  padding: '9px 20px', borderRadius: 6, border: 'none',
  background: 'var(--col-primary)', color: '#fff',
  fontSize: '0.82rem', fontWeight: 600, fontFamily: 'inherit',
  cursor: 'pointer', flex: 1,
};

const btnGhost: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '9px 18px', borderRadius: 6,
  border: '1px solid var(--col-border)', background: 'transparent',
  color: 'var(--col-text-muted)', fontSize: '0.82rem', fontWeight: 500,
  fontFamily: 'inherit', cursor: 'pointer',
};
