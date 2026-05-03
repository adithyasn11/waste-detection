import { getCsrfToken } from './auth-utils';

const API = '/api/admin';

async function request<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Error ${res.status}` }));
    throw new Error(err.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

function mutate<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const csrf = getCsrfToken();
  return request<T>(path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: csrf ? { 'X-CSRF-Token': csrf } : {},
  });
}

// ── Stats ──────────────────────────────────────────────────────────────────────
export interface AdminStats {
  total_reports: number;
  pending_reports: number;
  approved_reports: number;
  rejected_reports: number;
  flagged_reports: number;
  total_users: number;
  total_cleanups: number;
  open_cleanups: number;
  proof_pending_cleanups: number;
}

export const getStats = () => request<AdminStats>('/stats');

// ── Reports ────────────────────────────────────────────────────────────────────
export interface ReporterProfile {
  id: string;
  full_name: string;
  email: string | null;
  avatar_url: string | null;
  role: string;
  bio: string | null;
  location: string | null;
  organisation: string | null;
  phone: string | null;
  trust_tier: string | null;
  trust_points: number | null;
  reporter_verified: boolean;
  member_since: string | null;
}

export interface DetectionItem {
  class_name: string;
  confidence: number;
}

export interface AdminReport {
  id: string;
  reporter_id: string;
  media_url: string | null;
  thumbnail_url: string | null;
  media_type: string | null;  // 'image' | 'video'
  latitude: number;
  longitude: number;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  severity: string;
  primary_class: string | null;
  avg_confidence: number | null;
  total_objects: number;
  status: string;
  is_flagged: boolean;
  flag_reason: string | null;
  estimated_waste_kg: number | null;
  description: string | null;
  source_type: string | null;
  created_at: string;
  submitted_by_role: string;
  detections: DetectionItem[];
  reporter_profile: ReporterProfile | null;
}

export const getReports = (params: { limit?: number; offset?: number; status?: string; submitted_by_role?: string } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.status) qs.set('status', params.status);
  if (params.submitted_by_role) qs.set('submitted_by_role', params.submitted_by_role);
  return request<{ reports: AdminReport[]; count: number }>(`/reports?${qs}`);
};

export const approveReport = (id: string) => mutate('PUT', `/reports/${id}/approve`);
export const rejectReport = (id: string, reason: string) => mutate('PUT', `/reports/${id}/reject`, { reason });
export const flagReport = (id: string, flag_reason: string) => mutate('PUT', `/reports/${id}/flag`, { flag_reason });
export const deleteReport = (id: string) => mutate('DELETE', `/reports/${id}`);
export const deleteReporterReport = (id: string, reason: string) =>
  mutate('DELETE', `/reports/${id}/reporter-delete`, { reason });

// ── Users ──────────────────────────────────────────────────────────────────────
export interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
  is_suspended: boolean;
  reporter_verified: boolean;
  verification_requested: boolean;
  trust_tier: string | null;
  trust_points: number;
  profile_complete: boolean;
  created_at: string;
  last_seen_at: string | null;
  id_number: string | null;
  id_image_url: string | null;
  organisation: string | null;
  phone: string | null;
  bio: string | null;
  location: string | null;
  verification_revoked: boolean;
}

export const getUsers = (params: { limit?: number; offset?: number; role?: string } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.role) qs.set('role', params.role);
  return request<{ users: AdminUser[]; count: number }>(`/users?${qs}`);
};

export const getUser = (id: string) => request<AdminUser>(`/users/${id}`);

export const updateUser = (id: string, data: {
  role?: string;
  is_suspended?: boolean;
  reporter_verified?: boolean;
}) => mutate<{ status: string; user: AdminUser }>('PUT', `/users/${id}`, data);

export const deleteUser = (id: string) => mutate<{ deleted: boolean; user_id: string }>('DELETE', `/users/${id}`);

// ── Logs ───────────────────────────────────────────────────────────────────────
export interface AdminLog {
  id: string;
  source: string;
  actor_id: string;
  action: string;
  target_id: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
  actor: {
    id: string;
    full_name: string | null;
    email: string | null;
    role: string | null;
    avatar_url: string | null;
  } | null;
  target_context: Record<string, unknown> | null;
}

export const getLogs = (params: { limit?: number; offset?: number; action_filter?: string; search?: string } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.action_filter) qs.set('action_filter', params.action_filter);
  if (params.search) qs.set('search', params.search);
  return request<{ logs: AdminLog[]; count: number }>(`/logs?${qs}`);
};

// ── Cleanup Tasks (via /api/cleanup) ───────────────────────────────────────────
export interface CleanupTask {
  id: string;
  hotspot_id: string | null;
  report_id: string | null;
  assigned_to: string | null;
  created_by: string;
  status: string;
  priority: string;
  estimated_waste: number | null;
  actual_waste: number | null;
  notes: string | null;
  completion_photo_url: string | null;
  created_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  due_at: string | null;
}

export const getCleanupTasks = (params: { limit?: number; offset?: number; status?: string } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.status) qs.set('status', params.status);
  return fetch(`/api/cleanup?${qs}`, { credentials: 'include' })
    .then(r => r.json()) as Promise<{ tasks: CleanupTask[]; count: number }>;
};

// ── Hotspots (via /api/hotspots) ───────────────────────────────────────────────
export interface Hotspot {
  id: string;
  latitude: number;
  longitude: number;
  total_reports: number;
  total_waste: number;
  severity_score: number;
  dominant_class: string | null;
  radius_meters: number;
  address: string | null;
  is_active: boolean;
  created_at: string;
  last_updated: string;
}

export const getHotspots = (params: { limit?: number; offset?: number } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  return fetch(`/api/hotspots?${qs}`, { credentials: 'include' })
    .then(r => r.json()) as Promise<{ hotspots: Hotspot[]; count: number }>;
};

// ── Admin feedback (report-level star ratings) ─────────────────────────────────
export interface FeedbackItem {
  id: string;
  report_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  user_profile?: {
    id: string;
    full_name: string | null;
    email: string | null;
    role: string | null;
    avatar_url: string | null;
  } | null;
  report_summary?: {
    id: string;
    status: string | null;
    severity: string | null;
    city: string | null;
    address: string | null;
    created_at: string | null;
  } | null;
}

export const getFeedback = (params: { limit?: number; offset?: number; min_rating?: number } = {}) => {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.min_rating !== undefined) qs.set('min_rating', String(params.min_rating));
  return fetch(`/api/admin/feedback?${qs}`, { credentials: 'include' })
    .then(r => r.json()) as Promise<{ feedback: FeedbackItem[]; count: number }>;
};
