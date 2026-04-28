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
  if (!dateStr) return '';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function formatDateTime(dateStr: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Returns icon SVG + accent colour per notification type
function getKind(n: NotificationItem): { icon: React.ReactNode; color: string; bg: string } {
  const src = `${n.type ?? ''} ${n.title ?? ''} ${n.message ?? ''}`.toLowerCase();

  if (src.includes('approved') || src.includes('complete') || src.includes('confirm')) return {
    color: '#c8a96e', bg: 'rgba(200,169,110,0.12)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  };
  if (src.includes('reject') || src.includes('flag') || src.includes('delet') || src.includes('cancel')) return {
    color: '#f87171', bg: 'rgba(248,113,113,0.1)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  };
  if (src.includes('cleanup') || src.includes('task')) return {
    color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>,
  };
  if (src.includes('campaign')) return {
    color: '#a78bfa', bg: 'rgba(167,139,250,0.1)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>,
  };
  if (src.includes('report')) return {
    color: '#60a5fa', bg: 'rgba(96,165,250,0.1)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>,
  };
  return {
    color: '#94a3b8', bg: 'rgba(148,163,184,0.1)',
    icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>,
  };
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
  padding,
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

  const wrapStyle = useMemo(() => ({
    width: '100%',
    maxWidth: centered ? `${maxWidth}px` : undefined,
    margin: centered ? '0 auto' : undefined,
    padding: padding ?? 'clamp(24px,3vw,40px)',
    paddingBottom: '60px',
    boxSizing: 'border-box' as const,
  }), [centered, maxWidth, padding]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      if (isUnreadMode) qs.set('unread_only', 'true');
      const res = await fetch(`/api/notifications?${qs}`, { credentials: 'include' });
      if (!res.ok) throw new Error(await readError(res, 'Failed to load notifications'));
      const data: NotificationResponse = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count ?? 0);
      setCount(data.count ?? (data.notifications?.length ?? 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
      setNotifications([]); setCount(0);
    } finally { setLoading(false); }
  }, [isUnreadMode, offset]);

  useEffect(() => { void fetch('/api/auth/csrf', { credentials: 'include' }).catch(() => null); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setOffset(0); }, [filter]);

  async function csrfHeaders(): Promise<Record<string, string>> {
    let csrf = getCsrfToken();
    if (!csrf) { await fetch('/api/auth/csrf', { credentials: 'include' }).catch(() => null); csrf = getCsrfToken(); }
    return csrf ? { 'X-CSRF-Token': csrf } : {};
  }

  async function markRead(id: string) {
    const target = notifications.find(n => n.id === id);
    if (!target || target.is_read) return;
    setBusyId(id); setError('');
    try {
      const res = await fetch(`/api/notifications/${id}/read`, { method: 'PUT', credentials: 'include', headers: await csrfHeaders() });
      if (!res.ok) throw new Error(await readError(res, 'Failed to mark as read'));
      setNotifications(prev => isUnreadMode ? prev.filter(n => n.id !== id) : prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
      if (isUnreadMode) setCount(prev => Math.max(0, prev - 1));
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
    finally { setBusyId(null); }
  }

  async function markAllRead() {
    if (unreadCount <= 0 || markingAll) return;
    setMarkingAll(true); setError('');
    try {
      const res = await fetch('/api/notifications/read-all', { method: 'PUT', credentials: 'include', headers: await csrfHeaders() });
      if (!res.ok) throw new Error(await readError(res, 'Failed to mark all read'));
      setUnreadCount(0);
      if (isUnreadMode) { setNotifications([]); setCount(0); }
      else setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); }
    finally { setMarkingAll(false); }
  }

  return (
    <main style={wrapStyle}>
      <style>{'@keyframes _nspin{to{transform:rotate(360deg)}}'}</style>

      {/* ── Header ── */}
      <div style={{ marginBottom: 32, paddingBottom: 24, borderBottom: '1px solid #1e1a24', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.5rem,2.5vw,2rem)', fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '-0.02em', margin: '0 0 6px' }}>{title}</h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.38)', margin: 0 }}>{subtitle}</p>
        </div>
        {/* Unread count badge */}
        {unreadCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: 'rgba(200,169,110,0.08)', border: '1px solid rgba(200,169,110,0.2)', borderRadius: 100 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#c8a96e', boxShadow: '0 0 6px #c8a96e' }} />
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c8a96e' }}>{unreadCount} unread</span>
          </div>
        )}
      </div>

      {/* ── Controls ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
        {/* Filter pills */}
        <div style={{ display: 'flex', gap: 6 }}>
          {([
            { value: 'all' as InboxFilter, label: `All  ${count > 0 ? `(${count})` : ''}` },
            { value: 'unread' as InboxFilter, label: `Unread ${unreadCount > 0 ? `(${unreadCount})` : ''}` },
          ]).map(f => {
            const active = filter === f.value;
            return (
              <button key={f.value} onClick={() => setFilter(f.value)} style={{
                padding: '6px 16px', borderRadius: 100, cursor: 'pointer', fontSize: '0.78rem', fontWeight: active ? 700 : 500,
                border: `1px solid ${active ? 'rgba(200,169,110,0.4)' : '#2a2530'}`,
                background: active ? 'rgba(200,169,110,0.1)' : 'transparent',
                color: active ? '#c8a96e' : 'rgba(255,255,255,0.35)',
                transition: 'all 0.15s',
              }}>{f.label}</button>
            );
          })}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid #2a2530', background: 'transparent', color: 'rgba(255,255,255,0.35)', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
            Refresh
          </button>
          <button
            onClick={() => void markAllRead()}
            disabled={unreadCount === 0 || markingAll}
            style={{
              padding: '6px 14px', borderRadius: 8, fontSize: '0.75rem', fontWeight: 600, cursor: unreadCount === 0 ? 'not-allowed' : 'pointer',
              border: `1px solid ${unreadCount > 0 ? 'rgba(200,169,110,0.3)' : '#2a2530'}`,
              background: unreadCount > 0 ? 'rgba(200,169,110,0.08)' : 'transparent',
              color: unreadCount > 0 ? '#c8a96e' : 'rgba(255,255,255,0.2)',
              opacity: markingAll ? 0.6 : 1, transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {markingAll && <div style={{ width: 10, height: 10, border: '1.5px solid rgba(200,169,110,0.3)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_nspin 0.7s linear infinite' }} />}
            Mark all read
          </button>
        </div>
      </div>

      {/* ── Error ── */}
      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 8, color: '#f87171', fontSize: '0.8rem' }}>
          {error}
        </div>
      )}

      {/* ── Loading ── */}
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: '0.85rem', padding: '40px 0' }}>
          <div style={{ width: 16, height: 16, border: '2px solid rgba(200,169,110,0.15)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_nspin 0.7s linear infinite' }} />
          Loading notifications…
        </div>
      )}

      {/* ── Empty ── */}
      {!loading && notifications.length === 0 && (
        <div style={{ background: '#0D0B0F', border: '1px solid #1e1a24', borderRadius: 12, padding: '60px 32px', textAlign: 'center' }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(200,169,110,0.06)', border: '1px solid rgba(200,169,110,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'rgba(200,169,110,0.3)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>
            </svg>
          </div>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'rgba(255,255,255,0.45)', marginBottom: 4 }}>
            {isUnreadMode ? 'All caught up' : 'No notifications yet'}
          </p>
          <p style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.25)' }}>
            {isUnreadMode ? 'No unread notifications — everything is read.' : 'Notifications for report reviews, cleanups, and campaigns will appear here.'}
          </p>
        </div>
      )}

      {/* ── Notification list ── */}
      {!loading && notifications.length > 0 && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {notifications.map(n => {
              const kind = getKind(n);
              const isBusy = busyId === n.id;
              const ago = timeAgo(n.created_at);
              const dt = formatDateTime(n.created_at);

              return (
                <article
                  key={n.id}
                  style={{
                    display: 'flex', gap: 14, alignItems: 'flex-start',
                    background: n.is_read ? '#0D0B0F' : 'rgba(200,169,110,0.04)',
                    border: `1px solid ${n.is_read ? '#1e1a24' : 'rgba(200,169,110,0.2)'}`,
                    borderRadius: 10, padding: '16px 18px',
                    transition: 'background 0.2s, border-color 0.2s',
                    position: 'relative',
                  }}
                >
                  {/* Unread indicator bar */}
                  {!n.is_read && (
                    <div style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: '0 2px 2px 0', background: '#c8a96e' }} />
                  )}

                  {/* Icon */}
                  <div style={{
                    width: 36, height: 36, borderRadius: 9, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: kind.bg, border: `1px solid ${kind.color}30`,
                    color: kind.color,
                  }}>
                    {kind.icon}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 4 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700, color: n.is_read ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.9)', lineHeight: 1.3 }}>
                        {n.title || 'Notification'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {!n.is_read && (
                          <span style={{ fontSize: '0.6rem', fontWeight: 800, color: '#c8a96e', textTransform: 'uppercase', letterSpacing: '0.08em', background: 'rgba(200,169,110,0.1)', border: '1px solid rgba(200,169,110,0.25)', padding: '2px 8px', borderRadius: 20 }}>
                            New
                          </span>
                        )}
                        {ago && <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.25)', whiteSpace: 'nowrap' }}>{ago}</span>}
                      </div>
                    </div>

                    <p style={{ margin: 0, fontSize: '0.79rem', color: 'rgba(255,255,255,0.4)', lineHeight: 1.55 }}>
                      {n.message || 'No additional details.'}
                    </p>

                    {dt && (
                      <div style={{ marginTop: 6, fontSize: '0.66rem', color: 'rgba(255,255,255,0.2)', fontFamily: 'monospace' }}>{dt}</div>
                    )}
                  </div>

                  {/* Mark read button */}
                  {!n.is_read && (
                    <button
                      onClick={() => void markRead(n.id)}
                      disabled={isBusy}
                      style={{
                        flexShrink: 0, padding: '5px 12px', borderRadius: 7,
                        border: '1px solid rgba(200,169,110,0.25)', background: 'rgba(200,169,110,0.07)',
                        color: '#c8a96e', fontSize: '0.72rem', fontWeight: 600,
                        cursor: isBusy ? 'wait' : 'pointer', whiteSpace: 'nowrap',
                        display: 'flex', alignItems: 'center', gap: 5,
                        opacity: isBusy ? 0.6 : 1,
                      }}
                    >
                      {isBusy
                        ? <><div style={{ width: 9, height: 9, border: '1.5px solid rgba(200,169,110,0.3)', borderTopColor: '#c8a96e', borderRadius: '50%', animation: '_nspin 0.7s linear infinite' }} />Saving…</>
                        : <>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                            Mark read
                          </>
                      }
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          {/* ── Pagination ── */}
          <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.25)', fontFamily: 'monospace' }}>
              {notifications.length ? offset + 1 : 0}–{offset + notifications.length} of {count}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { label: '← Previous', onClick: () => setOffset(v => Math.max(0, v - LIMIT)), disabled: !canPrev },
                { label: 'Next →',     onClick: () => setOffset(v => v + LIMIT),              disabled: !canNext },
              ].map(btn => (
                <button
                  key={btn.label}
                  onClick={btn.onClick}
                  disabled={btn.disabled}
                  style={{
                    padding: '7px 16px', borderRadius: 8, fontSize: '0.78rem', fontWeight: 600, cursor: btn.disabled ? 'not-allowed' : 'pointer',
                    border: `1px solid ${btn.disabled ? '#1e1a24' : '#2a2530'}`,
                    background: 'transparent',
                    color: btn.disabled ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.45)',
                    transition: 'all 0.15s',
                  }}
                >{btn.label}</button>
              ))}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
