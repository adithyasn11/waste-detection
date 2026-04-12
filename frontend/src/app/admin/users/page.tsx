'use client';

import { useEffect, useState, useCallback } from 'react';
import { getUsers, updateUser, type AdminUser } from '@/lib/admin-api';
import { useAuth } from '@/context/AuthContext';
import styles from '../admin.module.css';

const LIMIT = 20;

const ROLE_TABS = [
  { value: '', label: 'All' },
  { value: 'user', label: 'Users' },
  { value: 'reporter', label: 'Reporters' },
  { value: 'admin', label: 'Admins' },
];

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return 'Never';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function roleBadge(role: string) {
  const cls = `badge${role.charAt(0).toUpperCase() + role.slice(1)}`;
  return <span className={`${styles.badge} ${styles[cls as keyof typeof styles] || ''}`}>{role}</span>;
}

export default function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Edit modal
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editSuspended, setEditSuspended] = useState(false);
  const [editVerified, setEditVerified] = useState(false);
  const [editTrustTier, setEditTrustTier] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getUsers({ limit: LIMIT, offset, role: roleFilter || undefined });
      setUsers(res.users);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [offset, roleFilter]);

  useEffect(() => { load(); }, [load]);

  const filteredUsers = search
    ? users.filter((u) =>
        (u.full_name || '').toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase())
      )
    : users;

  const openEdit = (u: AdminUser) => {
    setEditUser(u);
    setEditRole(u.role);
    setEditSuspended(u.is_suspended);
    setEditVerified(u.reporter_verified);
    setEditTrustTier(u.trust_tier || 'bronze');
  };

  const handleSave = async () => {
    if (!editUser) return;
    setActionLoading(editUser.id);
    try {
      const patch: Record<string, unknown> = {};
      if (editRole !== editUser.role) patch.role = editRole;
      if (editSuspended !== editUser.is_suspended) patch.is_suspended = editSuspended;
      if (editVerified !== editUser.reporter_verified) patch.reporter_verified = editVerified;
      if (editTrustTier !== (editUser.trust_tier || 'bronze')) patch.trust_tier = editTrustTier;

      if (Object.keys(patch).length === 0) {
        setEditUser(null);
        return;
      }

      const res = await updateUser(editUser.id, patch);
      setUsers((prev) => prev.map((u) => u.id === editUser.id ? { ...u, ...res.user } : u));
      setEditUser(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setActionLoading(null);
    }
  };

  const quickSuspend = async (u: AdminUser) => {
    setActionLoading(u.id);
    try {
      const res = await updateUser(u.id, { is_suspended: !u.is_suspended });
      setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, ...res.user } : x));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const quickVerify = async (u: AdminUser) => {
    setActionLoading(u.id);
    try {
      const res = await updateUser(u.id, { reporter_verified: true });
      setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, ...res.user } : x));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verify failed');
    } finally {
      setActionLoading(null);
    }
  };

  const changeFilter = (v: string) => {
    setRoleFilter(v);
    setOffset(0);
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>User Management</h1>
        <p className={styles.pageSubtitle}>Manage roles, verify reporters, and suspend accounts</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <div className={styles.filterTabs}>
        {ROLE_TABS.map((tab) => (
          <button
            key={tab.value}
            className={`${styles.filterTab} ${roleFilter === tab.value ? styles.filterTabActive : ''}`}
            onClick={() => changeFilter(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}><div className={styles.spinner} /><span>Loading users...</span></div>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <div className={styles.tableToolbar}>
              <span className={styles.tableTitle}>{filteredUsers.length} users</span>
              <div className={styles.searchWrap}>
                <svg className={styles.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
                <input
                  className={styles.searchInput}
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className={styles.empty}>
                <div className={styles.emptyTitle}>No users found</div>
                <div className={styles.emptyText}>{search ? 'Try a different search term' : 'No users match the current filter'}</div>
              </div>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Verification</th>
                    <th>Trust</th>
                    <th>Joined</th>
                    <th>Last Seen</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isSelf = currentAdmin?.id === u.id;
                    return (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{
                              width: 32, height: 32, borderRadius: '50%', background: 'var(--col-primary-dim)',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.75rem', fontWeight: 700, color: 'var(--col-primary)', flexShrink: 0
                            }}>
                              {(u.full_name || u.email)[0]?.toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                                {u.full_name || 'Unnamed'}
                                {isSelf && <span style={{ color: 'var(--col-text-muted)', fontSize: '0.7rem', marginLeft: 6 }}>(you)</span>}
                              </div>
                              <div style={{ color: 'var(--col-text-muted)', fontSize: '0.72rem' }}>{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>{roleBadge(u.role)}</td>
                        <td>
                          <span className={`${styles.badge} ${u.is_suspended ? styles.badgeSuspended : styles.badgeActive}`}>
                            {u.is_suspended ? 'Suspended' : 'Active'}
                          </span>
                        </td>
                        <td>
                          {u.role === 'reporter' ? (
                            u.reporter_verified ? (
                              <span className={`${styles.badge} ${styles.badgeApproved}`}>Verified</span>
                            ) : u.verification_requested ? (
                              <span className={`${styles.badge} ${styles.badgePending}`}>Pending</span>
                            ) : (
                              <span style={{ color: 'var(--col-text-dim)', fontSize: '0.75rem' }}>Not requested</span>
                            )
                          ) : (
                            <span style={{ color: 'var(--col-text-dim)', fontSize: '0.75rem' }}>N/A</span>
                          )}
                        </td>
                        <td>
                          <span style={{ textTransform: 'capitalize', fontSize: '0.78rem' }}>{u.trust_tier || 'bronze'}</span>
                          <span style={{ color: 'var(--col-text-dim)', fontSize: '0.7rem', marginLeft: 4 }}>({u.trust_points}pts)</span>
                        </td>
                        <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{new Date(u.created_at).toLocaleDateString()}</td>
                        <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{timeAgo(u.last_seen_at)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            {/* Quick verify for pending reporters */}
                            {u.role === 'reporter' && u.verification_requested && !u.reporter_verified && (
                              <button
                                className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                                disabled={actionLoading === u.id}
                                onClick={() => quickVerify(u)}
                              >
                                Verify
                              </button>
                            )}
                            {/* Suspend/Unsuspend (not self) */}
                            {!isSelf && (
                              <button
                                className={`${styles.btn} ${styles.btnSmall} ${u.is_suspended ? styles.btnSuccess : styles.btnDanger}`}
                                disabled={actionLoading === u.id}
                                onClick={() => quickSuspend(u)}
                              >
                                {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                              </button>
                            )}
                            <button
                              className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`}
                              onClick={() => openEdit(u)}
                            >
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <div className={styles.pagination}>
              <span className={styles.paginationInfo}>
                Showing {offset + 1}–{offset + filteredUsers.length}
              </span>
              <div className={styles.paginationBtns}>
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Previous</button>
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={users.length < LIMIT} onClick={() => setOffset(offset + LIMIT)}>Next</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <div className={styles.modalOverlay} onClick={() => setEditUser(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Edit User</h3>
              <button className={styles.btnIcon} onClick={() => setEditUser(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              <div style={{ marginBottom: 16, padding: '12px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--r-md)', border: '1px solid var(--col-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {editUser.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editUser.avatar_url} alt="Avatar" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--col-primary-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', fontWeight: 700, color: 'var(--col-primary)', flexShrink: 0 }}>
                      {(editUser.full_name || editUser.email)[0]?.toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{editUser.full_name || 'Unnamed'}</div>
                    <div style={{ color: 'var(--col-text-muted)', fontSize: '0.78rem' }}>{editUser.email}</div>
                    {editUser.organisation && <div style={{ color: 'var(--col-text-dim)', fontSize: '0.72rem' }}>{editUser.organisation}</div>}
                    {editUser.phone && <div style={{ color: 'var(--col-text-dim)', fontSize: '0.72rem' }}>{editUser.phone}</div>}
                  </div>
                </div>
              </div>

              {/* Reporter ID Verification Section */}
              {editUser.role === 'reporter' && editUser.verification_requested && !editUser.reporter_verified && (
                <div style={{ marginBottom: 16, padding: '14px', background: 'rgba(234, 179, 8, 0.06)', borderRadius: 'var(--r-md)', border: '1px solid rgba(234, 179, 8, 0.25)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#eab308', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 10 }}>
                    Reporter Verification Details
                  </div>
                  {editUser.id_number && (
                    <div style={{ marginBottom: 8 }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', fontWeight: 600 }}>ID / Badge Number: </span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--col-text)', fontWeight: 600, fontFamily: 'monospace' }}>{editUser.id_number}</span>
                    </div>
                  )}
                  {editUser.id_image_url ? (
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--col-text-muted)', fontWeight: 600, marginBottom: 6 }}>ID Document:</div>
                      <a href={editUser.id_image_url} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={editUser.id_image_url}
                          alt="ID document"
                          style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 'var(--r-sm)', border: '1px solid var(--col-border)', cursor: 'pointer' }}
                        />
                        <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', marginTop: 4 }}>Click to open full size</div>
                      </a>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: 'var(--col-text-dim)' }}>No ID document uploaded</div>
                  )}
                </div>
              )}

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Role</label>
                <select className={styles.select} value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                  <option value="user">User</option>
                  <option value="reporter">Reporter</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Trust Tier</label>
                <select className={styles.select} value={editTrustTier} onChange={(e) => setEditTrustTier(e.target.value)}>
                  <option value="bronze">Bronze</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="verified">Verified</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={editVerified} onChange={(e) => setEditVerified(e.target.checked)} />
                  <span className={styles.formLabel} style={{ margin: 0 }}>Reporter Verified</span>
                </label>
              </div>

              <div className={styles.formGroup}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={editSuspended} onChange={(e) => setEditSuspended(e.target.checked)} />
                  <span className={styles.formLabel} style={{ margin: 0, color: editSuspended ? '#ef4444' : undefined }}>
                    Account Suspended
                  </span>
                </label>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setEditUser(null)}>Cancel</button>
              <button
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={!!actionLoading}
                onClick={handleSave}
              >
                {actionLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
