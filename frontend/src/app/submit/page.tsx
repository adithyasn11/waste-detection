'use client';

import { useState } from 'react';
import styles from '@/app/page.module.css';

// Using dummy UUID provided by seed_script to bypass Supabase FK constraints for MVP
const DUMMY_REPORTER_ID = "00000000-0000-0000-0000-000000000000";

export default function SubmitPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setPreview(URL.createObjectURL(e.target.files[0]));
      setStatus(''); // Clear previous status
    }
  };

  const handleSubmit = async () => {
    if (!file) return;
    setLoading(true);
    setStatus('Detecting objects via AI...');
    
    try {
      // Step 1: Hit YOLOv8 /detect via FastAPI API
      const formData = new FormData();
      formData.append('file', file);
      
      const detectRes = await fetch('http://localhost:8000/detect', {
        method: 'POST',
        body: formData,
      });
      const detectData = await detectRes.json();
      
      if (!detectRes.ok) throw new Error(detectData.detail || "Detection failed");

      setStatus('AI detection complete! Saving report...');

      // Step 2: Push to database via CRUD route
      const reportPayload = {
        reporter_id: DUMMY_REPORTER_ID, // Represents currently logged-in user
        media_url: detectData.image_url,
        media_type: 'image',
        latitude: 12.9716,   // Mock GPS (Bangalore)
        longitude: 77.5946,
        description: "New Waste Spot detected by app",
        severity: "medium",
        total_objects: detectData.summary.total_objects,
        primary_class: detectData.summary.primary_class,
        avg_confidence: detectData.summary.avg_confidence,
        detections: detectData.detections
      };

      const reportRes = await fetch('http://localhost:8000/reports/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(reportPayload)
      });
      const reportData = await reportRes.json();
      
      if (!reportRes.ok) throw new Error(reportData.detail || "Report formulation failed");

      setStatus(`✅ Success! Report ID: ${reportData.report_id}`);
    } catch (error: unknown) {
      console.error(error);
      setStatus(`❌ Error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.main}>
      <div className={styles.heroContainer}>
        <div className={styles.heroContent}>
          <div className={styles.uploadCard}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Submit Field Report</h2>
            </div>
            <div className={styles.dropZone} style={{ flexDirection: 'column' }}>
              {!preview ? (
                <>
                  <input type="file" onChange={handleFileChange} accept="image/*" style={{marginBottom: '1rem', width: '100%'}} />
                  <p>Upload a trash image for AI analysis</p>
                </>
              ) : (
                <img src={preview} alt="Upload preview" style={{maxWidth: '100%', borderRadius: '8px'}} />
              )}
            </div>
            
            {preview && (
              <div style={{display: 'flex', gap: '1rem', marginTop: '1rem'}}>
                <button onClick={() => { setFile(null); setPreview(null); }} className={styles.secondaryBtn} style={{flex: 1}}>
                  Clear
                </button>
                <button onClick={handleSubmit} disabled={loading} className={styles.primaryBtn} style={{flex: 1}}>
                  {loading ? 'Processing...' : 'Submit to AI & DB'}
                </button>
              </div>
            )}
            
            {status && (
              <div style={{marginTop: '1rem', padding: '10px', background: 'var(--col-surface)', borderRadius: '8px', border: '1px solid var(--col-border)'}}>
                {status}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
