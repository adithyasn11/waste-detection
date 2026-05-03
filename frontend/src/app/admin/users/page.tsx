'use client';

import { useEffect, useState, useCallback } from 'react';
import { getUsers, updateUser, deleteUser, type AdminUser } from '@/lib/admin-api';
import { fmtDate as istFmtDate, timeAgo as istTimeAgo } from '@/lib/date-utils';
import { useAuth } from '@/context/AuthContext';
import styles from '../admin.module.css';
import PageLoader from '@/components/PageLoader';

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
  const [totalCount, setTotalCount] = useState(0);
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
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<AdminUser | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await getUsers({ limit: LIMIT, offset, role: roleFilter || undefined });
      setUsers(res.users);
      setTotalCount(res.count ?? res.users.length);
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
  };

  const handleSave = async () => {
    if (!editUser) return;
    setActionLoading(editUser.id);
    try {
      const patch: Record<string, unknown> = {};
      if (editRole !== editUser.role) patch.role = editRole;
      if (editSuspended !== editUser.is_suspended) patch.is_suspended = editSuspended;
      if (editRole === 'reporter') {
        if (editVerified !== editUser.reporter_verified) patch.reporter_verified = editVerified;
      } else if (editUser.reporter_verified) {
        patch.reporter_verified = false;
      }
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
    if (u.role === 'admin') {
      setError('Admin accounts cannot be suspended');
      return;
    }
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

  const handleDelete = async (u: AdminUser) => {
    setActionLoading(u.id);
    try {
      await deleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      setTotalCount((prev) => prev - 1);
      setDeleteConfirmUser(null);
      setEditUser(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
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
        <PageLoader visible={true} />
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
                            {u.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={u.avatar_url}
                                alt="avatar"
                                style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--col-border)' }}
                              />
                            ) : (
                              <div style={{
                                width: 32, height: 32, borderRadius: '50%', background: 'var(--col-primary-dim)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '0.75rem', fontWeight: 700, color: 'var(--col-primary)', flexShrink: 0
                              }}>
                                {(u.full_name || u.email)[0]?.toUpperCase()}
                              </div>
                            )}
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
                          {u.is_suspended ? (
                            <span className={`${styles.badge} ${styles.badgeSuspended}`}>Suspended</span>
                          ) : u.role === 'reporter' ? (
                            u.reporter_verified ? (
                              <span className={`${styles.badge} ${styles.badgeApproved}`}>Verified</span>
                            ) : u.verification_revoked ? (
                              <span className={`${styles.badge} ${styles.badgeSuspended}`}>Revoked</span>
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
                        <td style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)' }}>{istFmtDate(u.created_at)}</td>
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
                            {!isSelf && u.role !== 'admin' && (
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
                {totalCount === 0
                  ? 'Showing 0 users'
                  : `Showing ${offset + 1}–${Math.min(offset + users.length, totalCount)} of ${totalCount}`}
              </span>
              <div className={styles.paginationBtns}>
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Previous</button>
                <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnGhost}`} disabled={offset + LIMIT >= totalCount} onClick={() => setOffset(offset + LIMIT)}>Next</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmUser && (
        <div className={styles.modalOverlay} onClick={() => setDeleteConfirmUser(null)}>
          <div className={styles.modal} style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Delete Account</h3>
              <button className={styles.btnIcon} onClick={() => setDeleteConfirmUser(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className={styles.modalBody}>
              <div style={{ color: '#ef4444', fontWeight: 600, marginBottom: 10 }}>This action is permanent and cannot be undone.</div>
              <div style={{ fontSize: '0.875rem', color: 'var(--col-text-muted)', marginBottom: 16 }}>
                Deleting <strong>{deleteConfirmUser.full_name || deleteConfirmUser.email}</strong> will permanently remove their account, all reports, detections, cleanup tasks, and all other associated data.
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button className={`${styles.btn} ${styles.btnGhost}`} onClick={() => setDeleteConfirmUser(null)}>Cancel</button>
              <button
                className={`${styles.btn} ${styles.btnDanger}`}
                disabled={actionLoading === deleteConfirmUser.id}
                onClick={() => handleDelete(deleteConfirmUser)}
              >
                {actionLoading === deleteConfirmUser.id ? 'Deleting...' : 'Yes, Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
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
              {/* User Profile Info */}
              <div style={{ marginBottom: 16, padding: '14px', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--r-md)', border: '1px solid var(--col-border)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  {editUser.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editUser.avatar_url} alt="Avatar" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '2px solid var(--col-border)' }} />
                  ) : (
                    <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--col-primary-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', fontWeight: 700, color: 'var(--col-primary)', flexShrink: 0, border: '2px solid var(--col-border)' }}>
                      {(editUser.full_name || editUser.email)[0]?.toUpperCase()}
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: 2 }}>{editUser.full_name || 'Unnamed'}</div>
                    <div style={{ color: 'var(--col-text-muted)', fontSize: '0.8rem', marginBottom: 8 }}>{editUser.email}</div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px 12px' }}>
                      {editUser.organisation && (
                        <div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--col-text-dim)', textTransform: 'uppercase' }}>Organisation</div>
                          <div style={{ fontSize: '0.8rem' }}>{editUser.organisation}</div>
                        </div>
                      )}
                      {editUser.phone && (
                        <div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--col-text-dim)', textTransform: 'uppercase' }}>Phone</div>
                          <div style={{ fontSize: '0.8rem' }}>{editUser.phone}</div>
                        </div>
                      )}
                      {editUser.location && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--col-text-dim)', textTransform: 'uppercase' }}>Location</div>
                          <div style={{ fontSize: '0.8rem' }}>{editUser.location}</div>
                        </div>
                      )}
                      {editUser.bio && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--col-text-dim)', textTransform: 'uppercase' }}>Bio</div>
                          <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: 'var(--col-text-muted)' }}>&quot;{editUser.bio}&quot;</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Reporter ID Verification Section */}
              {editRole === 'reporter' && (
                <div style={{ marginBottom: 16, padding: '14px', background: editVerified ? 'rgba(34, 197, 94, 0.05)' : editUser.verification_revoked && !editVerified ? 'rgba(220, 38, 38, 0.05)' : 'rgba(234, 179, 8, 0.06)', borderRadius: 'var(--r-md)', border: `1px solid ${editVerified ? 'rgba(34, 197, 94, 0.25)' : editUser.verification_revoked && !editVerified ? 'rgba(220,38,38,0.25)' : 'rgba(234, 179, 8, 0.25)'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: editVerified ? '#22c55e' : editUser.verification_revoked && !editVerified ? '#ef4444' : '#eab308', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                      Reporter Verification {editVerified ? '(Verified)' : editUser.verification_revoked ? '(Revoked)' : editUser.verification_requested ? '(Pending Review)' : '(Not Requested)'}
                    </div>
                    {/* Quick action button inside modal config */}
                    <button 
                      className={`${styles.btn} ${styles.btnSmall} ${editVerified ? styles.btnDanger : styles.btnSuccess}`}
                      onClick={() => setEditVerified(!editVerified)}
                      type="button"
                    >
                      {editVerified ? 'Revoke Verification' : 'Verify Reporter'}
                    </button>
                  </div>

                  {editUser.id_number && (
                    <div style={{ marginBottom: 10 }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', fontWeight: 600 }}>ID / Badge Number: </span>
                      <span style={{ fontSize: '0.85rem', color: 'var(--col-text)', fontWeight: 600, fontFamily: 'monospace', padding: '2px 6px', background: 'rgba(255,255,255,0.1)', borderRadius: 4 }}>{editUser.id_number}</span>
                    </div>
                  )}
                  {editUser.id_image_url ? (
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--col-text-muted)', fontWeight: 600, marginBottom: 6 }}>ID Document:</div>
                      <a href={editUser.id_image_url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', borderRadius: 'var(--r-md)', overflow: 'hidden', border: '1px solid var(--col-border)' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={editUser.id_image_url}
                          alt="ID document"
                          style={{ width: '100%', maxHeight: 240, objectFit: 'contain', background: '#000', cursor: 'pointer', display: 'block' }}
                        />
                      </a>
                      <div style={{ fontSize: '0.7rem', color: 'var(--col-text-dim)', marginTop: 6, textAlign: 'center' }}>Click image to open full size in new tab</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: 'var(--col-text-dim)', padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--r-sm)', textAlign: 'center' }}>
                      No ID document uploaded by this reporter.
                    </div>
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
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={editSuspended} onChange={(e) => setEditSuspended(e.target.checked)} />
                  <span className={styles.formLabel} style={{ margin: 0, color: editSuspended ? '#ef4444' : undefined }}>
                    Account Suspended
                  </span>
                </label>
              </div>
            </div>
            <div className={styles.modalFooter}>
              {editUser.role !== 'admin' && (
                <button
                  className={`${styles.btn} ${styles.btnDanger}`}
                  disabled={!!actionLoading}
                  onClick={() => setDeleteConfirmUser(editUser)}
                  style={{ marginRight: 'auto' }}
                >
                  Delete Account
                </button>
              )}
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
