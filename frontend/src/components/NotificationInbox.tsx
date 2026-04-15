'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getCsrfToken } from '@/lib/auth-utils';

type InboxFilter = 'all' | 'unread';

interface NotificationItem {
  id: string;
  title: string | null;
  message: string | null;
  is_read: boolean;
  created_at: string | null;
  type?: string | null;
}

interface NotificationResponse {
  notifications: NotificationItem[];
  unread_count: number;
  count?: number;
}

interface NotificationInboxProps {
  title: string;
  subtitle: string;
  centered?: boolean;
  maxWidth?: number;
  padding?: string;
}

const LIMIT = 20;

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return 'Unknown time';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

function formatDateTime(dateStr: string | null): string {
  if (!dateStr) return 'Unknown date';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function inferKind(n: NotificationItem): { label: string; color: string } {
  const source = `${n.type ?? ''} ${n.title ?? ''} ${n.message ?? ''}`.toLowerCase();
  if (source.includes('approved') || source.includes('complete')) return { label: 'OK', color: '#22c55e' };
  if (source.includes('reject') || source.includes('delete') || source.includes('flag')) return { label: '!', color: '#f87171' };
  if (source.includes('cleanup')) return { label: 'CL', color: '#38bdf8' };
  if (source.includes('campaign')) return { label: 'CP', color: '#a78bfa' };
  return { label: 'IN', color: '#94a3b8' };
}

async function readError(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  return body?.detail || fallback;
}

export default function NotificationInbox({
  title,
  subtitle,
  centered = false,
  maxWidth = 940,
  padding = '32px 36px',
}: NotificationInboxProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [count, setCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState('');

  const isUnreadMode = filter === 'unread';
  const canPrev = offset > 0;
  const canNext = offset + notifications.length < count;

  const headerStyle = useMemo(
    () => ({
      width: '100%',
      maxWidth: centered ? `${maxWidth}px` : undefined,
      margin: centered ? '0 auto' : undefined,
      padding,
    }),
    [centered, maxWidth, padding],
  );

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        limit: String(LIMIT),
        offset: String(offset),
      });
      if (isUnreadMode) qs.set('unread_only', 'true');

      const res = await fetch(`/api/notifications?${qs.toString()}`, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(await readError(res, 'Failed to load notifications'));
      }
      const data: NotificationResponse = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count ?? 0);
      setCount(data.count ?? (data.notifications?.length ?? 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
      setNotifications([]);
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, [isUnreadMode, offset]);

  useEffect(() => {
    void fetch('/api/auth/csrf', { credentials: 'include' }).catch(() => null);
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    setOffset(0);
  }, [filter]);

  async function csrfHeaders(): Promise<Record<string, string>> {
    let csrf = getCsrfToken();
    if (!csrf) {
      await fetch('/api/auth/csrf', { credentials: 'include' }).catch(() => null);
      csrf = getCsrfToken();
    }
    return csrf ? { 'X-CSRF-Token': csrf } : {};
  }

  async function markRead(id: string) {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.is_read) return;

    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: 'PUT',
        credentials: 'include',
        headers: await csrfHeaders(),
      });
      if (!res.ok) {
        throw new Error(await readError(res, 'Failed to mark notification as read'));
      }

      setNotifications((prev) => {
        if (isUnreadMode) return prev.filter((n) => n.id !== id);
        return prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      });
      setUnreadCount((prev) => Math.max(0, prev - 1));
      if (isUnreadMode) setCount((prev) => Math.max(0, prev - 1));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update notification');
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (unreadCount <= 0 || markingAll) return;
    setMarkingAll(true);
    setError('');
    try {
      const res = await fetch('/api/notifications/read-all', {
        method: 'PUT',
        credentials: 'include',
        headers: await csrfHeaders(),
      });
      if (!res.ok) {
        throw new Error(await readError(res, 'Failed to mark all notifications as read'));
      }

      setUnreadCount(0);
      if (isUnreadMode) {
        setNotifications([]);
        setCount(0);
      } else {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update notifications');
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <main style={headerStyle}>
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ color: 'var(--col-text)', marginBottom: 6, fontSize: '1.4rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
          {title}
        </h1>
        <p style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem' }}>{subtitle}</p>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilter('all')}
            style={{
              border: '1px solid var(--col-border)',
              background: filter === 'all' ? 'var(--col-primary-dim)' : 'transparent',
              color: filter === 'all' ? 'var(--col-primary)' : 'var(--col-text-muted)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            All ({count})
          </button>
          <button
            onClick={() => setFilter('unread')}
            style={{
              border: '1px solid var(--col-border)',
              background: filter === 'unread' ? 'var(--col-primary-dim)' : 'transparent',
              color: filter === 'unread' ? 'var(--col-primary)' : 'var(--col-text-muted)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            onClick={() => void loadNotifications()}
            style={{
              border: '1px solid var(--col-border)',
              background: 'transparent',
              color: 'var(--col-text-muted)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Refresh
          </button>
          <button
            onClick={() => void markAllRead()}
            disabled={unreadCount === 0 || markingAll}
            style={{
              border: '1px solid rgba(26, 86, 219, 0.28)',
              background: unreadCount === 0 ? 'transparent' : 'var(--col-primary-dim)',
              color: unreadCount === 0 ? 'var(--col-text-dim)' : 'var(--col-primary)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: unreadCount === 0 ? 'not-allowed' : 'pointer',
              opacity: markingAll ? 0.7 : 1,
            }}
          >
            Mark all read
          </button>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 12, borderRadius: 8, border: '1px solid rgba(248, 113, 113, 0.35)', background: 'rgba(248, 113, 113, 0.08)', color: '#f87171', padding: '10px 12px', fontSize: '0.8rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--col-text-muted)', fontSize: '0.85rem', padding: '28px 0' }}>
          <div style={{ width: 16, height: 16, border: '2px solid var(--col-border)', borderTopColor: 'var(--col-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div style={{ border: '1px dashed var(--col-border-mid)', borderRadius: 10, padding: '30px 18px', textAlign: 'center', color: 'var(--col-text-muted)', fontSize: '0.84rem' }}>
          {isUnreadMode ? 'No unread notifications.' : 'No notifications yet.'}
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gap: 10 }}>
            {notifications.map((n) => {
              const kind = inferKind(n);
              const isBusy = busyId === n.id;
              return (
                <article
                  key={n.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                    border: n.is_read ? '1px solid var(--col-border)' : '1px solid rgba(26, 86, 219, 0.35)',
                    background: n.is_read ? 'var(--col-card)' : 'rgba(26, 86, 219, 0.08)',
                    borderRadius: 10,
                    padding: '12px 14px',
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.64rem',
                      fontWeight: 700,
                      letterSpacing: '0.02em',
                      color: kind.color,
                      background: `${kind.color}22`,
                      border: `1px solid ${kind.color}4d`,
                      flexShrink: 0,
                    }}
                  >
                    {kind.label}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ color: 'var(--col-text)', fontSize: '0.85rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {n.title || 'Notification'}
                      </div>
                      {!n.is_read && (
                        <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--col-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          New
                        </span>
                      )}
                    </div>
                    <p style={{ marginTop: 4, color: 'var(--col-text-muted)', fontSize: '0.79rem', lineHeight: 1.5 }}>
                      {n.message || 'No additional details.'}
                    </p>
                    <div style={{ marginTop: 6, fontSize: '0.7rem', color: 'var(--col-text-dim)' }} title={formatDateTime(n.created_at)}>
                      {timeAgo(n.created_at)} - {formatDateTime(n.created_at)}
                    </div>
                  </div>

                  {!n.is_read && (
                    <button
                      onClick={() => void markRead(n.id)}
                      disabled={isBusy}
                      style={{
                        border: '1px solid var(--col-border)',
                        background: 'transparent',
                        color: 'var(--col-text-muted)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: isBusy ? 'wait' : 'pointer',
                        minWidth: 86,
                      }}
                    >
                      {isBusy ? 'Saving...' : 'Mark read'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--col-text-dim)', fontSize: '0.74rem' }}>
              Showing {notifications.length ? offset + 1 : 0}-{offset + notifications.length} of {count}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => setOffset((v) => Math.max(0, v - LIMIT))}
                disabled={!canPrev}
                style={{
                  border: '1px solid var(--col-border)',
                  background: 'transparent',
                  color: canPrev ? 'var(--col-text-muted)' : 'var(--col-text-dim)',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: '0.75rem',
                  cursor: canPrev ? 'pointer' : 'not-allowed',
                }}
              >
                Previous
              </button>
              <button
                onClick={() => setOffset((v) => v + LIMIT)}
                disabled={!canNext}
                style={{
                  border: '1px solid var(--col-border)',
                  background: 'transparent',
                  color: canNext ? 'var(--col-text-muted)' : 'var(--col-text-dim)',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: '0.75rem',
                  cursor: canNext ? 'pointer' : 'not-allowed',
                }}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
