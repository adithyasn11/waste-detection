'use client';

import { useState } from 'react';
import styles from '@/app/page.module.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    // Simulate auth logic (Supabase integration happens here)
    setTimeout(() => {
      setLoading(false);
      window.location.href = '/submit';
    }, 1000);
  };

  return (
    <div className={styles.main}>
      <div className={styles.heroContainer}>
        <div className={styles.heroBlur} />
        <div className={styles.heroContent}>
          <div className={styles.uploadCard}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Login to WasteVision</h2>
            </div>
            <div className={styles.dropZone}>
              <form onSubmit={handleLogin} style={{display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%'}}>
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@wastevision.ai" 
                  style={{padding: '12px', borderRadius: '8px', background: 'var(--col-surface)', border: '1px solid var(--col-border)', color: '#fff'}}
                  required 
                />
                <input 
                  type="password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password" 
                  style={{padding: '12px', borderRadius: '8px', background: 'var(--col-surface)', border: '1px solid var(--col-border)', color: '#fff'}}
                  required 
                />
                <button type="submit" disabled={loading} className={styles.primaryBtn} style={{width: '100%'}}>
                  {loading ? 'Authenticating...' : 'Sign In'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
