'use client';

import { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import styles from '@/app/page.module.css';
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
  useAuth(); // Verify authentication context is available
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [success, setSuccess] = useState<string>('');
  const [detections, setDetections] = useState<Detection[]>([]);
  const [severity, setSeverity] = useState<string>('medium');
  const [description, setDescription] = useState<string>('');
  const [step, setStep] = useState<'upload' | 'review' | 'done'>('upload');
  const [detectResult, setDetectResult] = useState<{ image_url: string; summary: { total_objects: number; primary_class: string | null; avg_confidence: number } } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Revoke object URL when preview changes or component unmounts
  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(selected));
      setStatus('');
      setDetections([]);
      setDetectResult(null);
      setStep('upload');
    }
  };

  const handleDetect = async () => {
    if (!file) return;
    setLoading(true);
    setStatus('Running AI detection...');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`${API_URL}/detect/`, {
        method: 'POST',
        headers: {
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Detection failed');

      setDetectResult(data);
      setDetections(data.detections || []);
      setStatus('');
      setStep('review');
    } catch (err: unknown) {
      setStatus(`Detection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!detectResult || !file) return;
    setLoading(true);
    setStatus('Saving report to database...');

    // Try to get GPS coordinates from browser
    let latitude = 12.9716;
    let longitude = 77.5946;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 })
      );
      latitude = pos.coords.latitude;
      longitude = pos.coords.longitude;
    } catch {
      // GPS not available — use default coordinates
    }

    const reportPayload = {
      media_url: detectResult.image_url,
      media_type: 'image',
      original_filename: file.name,
      file_size_bytes: file.size,
      latitude,
      longitude,
      description: description || 'Waste spotted by WasteVision reporter',
      severity,
      total_objects: detectResult.summary.total_objects,
      primary_class: detectResult.summary.primary_class,
      avg_confidence: detectResult.summary.avg_confidence,
      detections,
    };

    try {
      const res = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken() || '',
        },
        credentials: 'include',
        body: JSON.stringify(reportPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Submit failed');

      setSuccess(`Report submitted! ID: ${data.report_id}`);
      setStatus('');
      setStep('done');
    } catch (err: unknown) {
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
    setSuccess('');
    setDescription('');
    setSeverity('medium');
    setStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const CLASS_ICON: Record<string, string> = {
    general_waste: 'GW',
    plastic_bag: 'PB',
    plastic_bottle: 'PT',
  };

  return (
    <div className={styles.main}>
      <div className={styles.heroContainer}>
        <div className={styles.heroContent}>
          <div className={styles.uploadCard} style={{ maxWidth: '620px' }}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Submit Field Report</h2>
              <p style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>
                {step === 'upload' && 'Step 1 of 3 — Upload image'}
                {step === 'review' && 'Step 2 of 3 — Review AI detections'}
                {step === 'done' && 'Step 3 of 3 — Done'}
              </p>
            </div>

            {/* Step 1: Upload */}
            {step === 'upload' && (
              <div className={styles.dropZone} style={{ flexDirection: 'column', gap: '1rem' }}>
                {!preview ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handleFileChange}
                      accept="image/*"
                      style={{ width: '100%' }}
                    />
                    <p style={{ color: 'var(--col-text-muted)' }}>Upload a photo of the waste area</p>
                  </>
                ) : (
                  <>
                    <img src={preview} alt="Preview" style={{ maxWidth: '100%', borderRadius: '8px' }} />
                    <div style={{ display: 'flex', gap: '1rem', width: '100%' }}>
                      <button onClick={reset} className={styles.secondaryBtn} style={{ flex: 1 }}>
                        Clear
                      </button>
                      <button onClick={handleDetect} disabled={loading} className={styles.primaryBtn} style={{ flex: 1 }}>
                        {loading ? 'Detecting...' : 'Run AI Detection'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Step 2: Review detections */}
            {step === 'review' && detectResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <img src={preview!} alt="Upload" style={{ maxWidth: '100%', borderRadius: '8px' }} />

                {/* Detection results */}
                <div style={{ padding: '12px', background: 'var(--col-surface)', borderRadius: '8px', border: '1px solid var(--col-border)' }}>
                  <p style={{ color: 'var(--col-text-muted)', fontSize: '0.8rem', marginBottom: '8px' }}>AI Detection Results</p>
                  <p style={{ marginBottom: '8px' }}>
                    <strong>{detectResult.summary.total_objects}</strong> object{detectResult.summary.total_objects !== 1 ? 's' : ''} detected
                    {detectResult.summary.primary_class && (
                      <> — primary: {CLASS_ICON[detectResult.summary.primary_class] || ''} {detectResult.summary.primary_class.replace(/_/g, ' ')}</>
                    )}
                  </p>
                  {detections.slice(0, 5).map((d, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--col-text-muted)', padding: '4px 0' }}>
                      <span>{CLASS_ICON[d.class_name] || '--'} {d.class_name.replace(/_/g, ' ')}</span>
                      <span>{Math.round(d.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>

                {/* Description */}
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional: describe the waste area..."
                  rows={3}
                  style={{ padding: '12px', borderRadius: '8px', background: 'var(--col-surface)', border: '1px solid var(--col-border)', color: '#fff', resize: 'vertical', fontFamily: 'inherit' }}
                />

                {/* Severity */}
                <div>
                  <p style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem', marginBottom: '8px' }}>Severity level:</p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {['low', 'medium', 'high', 'critical'].map((s) => (
                      <button
                        key={s}
                        onClick={() => setSeverity(s)}
                        style={{
                          flex: 1, padding: '8px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                          background: severity === s ? 'var(--col-accent)' : 'var(--col-surface)',
                          color: severity === s ? '#fff' : 'var(--col-text-muted)',
                          fontSize: '0.8rem', textTransform: 'capitalize',
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem' }}>
                  <button onClick={reset} className={styles.secondaryBtn} style={{ flex: 1 }}>
                    Start Over
                  </button>
                  <button onClick={handleSubmit} disabled={loading} className={styles.primaryBtn} style={{ flex: 1 }}>
                    {loading ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Done */}
            {step === 'done' && (
              <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(6,214,160,0.12)', border: '1px solid rgba(6,214,160,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--col-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
                <p style={{ color: '#4ade80', fontSize: '1.1rem', marginBottom: '8px' }}>{success}</p>
                <p style={{ color: 'var(--col-text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>
                  Your report is pending admin review. Thank you for helping keep the environment clean!
                </p>
                <button onClick={reset} className={styles.primaryBtn}>
                  Submit Another Report
                </button>
              </div>
            )}

            {status && (
              <div style={{ marginTop: '1rem', padding: '10px', background: 'var(--col-surface)', borderRadius: '8px', border: '1px solid var(--col-border)', color: status.includes('failed') || status.includes('Error') ? '#f87171' : 'var(--col-text-muted)' }}>
                {status}
              </div>
            )}
          </div>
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
