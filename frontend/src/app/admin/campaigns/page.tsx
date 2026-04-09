'use client';

import { useEffect, useState, useCallback } from 'react';
import styles from '../admin.module.css';

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: string;
  start_date: string | null;
  end_date: string | null;
  target_area: string | null;
  participants_count: number;
  reports_count: number;
  waste_collected_kg: number | null;
  created_by: string;
  created_at: string;
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    draft: styles.badgeUser,
    active: styles.badgeApproved,
    completed: styles.badgeCompleted,
    cancelled: styles.badgeCancelled,
  };
  return <span className={`${styles.badge} ${map[status] || styles.badgePending}`}>{status}</span>;
}

export default function AdminCampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/campaigns/', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load campaigns');
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Cleanup Campaigns</h1>
        <p className={styles.pageSubtitle}>Organize and track community cleanup events</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading campaigns...</span></div>
      ) : campaigns.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>&#127942;</div>
          <div className={styles.emptyTitle}>No campaigns yet</div>
          <div className={styles.emptyText}>Campaigns will be available once the campaign system is fully set up</div>
        </div>
      ) : (
        <div className={styles.cardGrid}>
          {campaigns.map((c) => (
            <div key={c.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{c.name}</div>
                {statusBadge(c.status)}
              </div>
              <div className={styles.cardBody}>
                {c.description && <p style={{ marginBottom: 10 }}>{c.description}</p>}
                <div style={{ display: 'flex', gap: 16, fontSize: '0.78rem' }}>
                  <span><strong>{c.participants_count}</strong> participants</span>
                  <span><strong>{c.reports_count}</strong> reports</span>
                  {c.waste_collected_kg && <span><strong>{c.waste_collected_kg}</strong> kg collected</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
