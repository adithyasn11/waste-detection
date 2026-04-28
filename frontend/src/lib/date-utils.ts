export const IST = 'Asia/Kolkata';

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    timeZone: IST,
  });
}

export function fmtDateTime(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
    timeZone: IST,
  });
}

export function fmtDateShort(d: string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short',
    timeZone: IST,
  });
}

export function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(dateStr);
}

// Returns the effective display status based on current IST time, overriding
// stale backend values. 'cancelled' and 'pending_approval' are never overridden.
export type CampaignStatus = 'upcoming' | 'active' | 'today' | 'completed' | 'cancelled' | 'pending_approval';

export function effectiveCampaignStatus(
  status: string,
  starts_at: string,
  ends_at: string,
): CampaignStatus {
  if (status === 'cancelled' || status === 'pending_approval') return status as CampaignStatus;
  const now = new Date();
  const starts = new Date(starts_at);
  const ends = new Date(ends_at);
  if (now > ends) return 'completed';
  if (now >= starts) {
    // Check if starts today in IST
    const todayIST = now.toLocaleDateString('en-CA', { timeZone: IST }); // YYYY-MM-DD
    const startsIST = starts.toLocaleDateString('en-CA', { timeZone: IST });
    if (todayIST === startsIST) return 'today';
    return 'active';
  }
  // Upcoming — check if it starts today in IST
  const todayIST = now.toLocaleDateString('en-CA', { timeZone: IST });
  const startsIST = starts.toLocaleDateString('en-CA', { timeZone: IST });
  if (todayIST === startsIST) return 'today';
  return 'upcoming';
}
