'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** If specified, only these roles can access the page. */
  roles?: string[];
}

/**
 * Wraps a page to require authentication (and optionally a specific role).
 * Redirects unauthenticated users to /auth/login.
 * Redirects users with an insufficient role to /map.
 *
 * Usage:
 *   export default function SubmitPage() {
 *     return (
 *       <ProtectedRoute roles={['reporter', 'admin']}>
 *         ...page content...
 *       </ProtectedRoute>
 *     );
 *   }
 */
export default function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace('/auth/login');
      return;
    }

    // Unverified reporters are locked to the pending-verification page
    if (user.role === 'reporter' && !user.reporter_verified) {
      router.replace('/pending-verification');
      return;
    }

    if (roles && !roles.includes(user.role)) {
      // Redirect to the correct home for their actual role
      if (user.role === 'admin') router.replace('/admin');
      else if (user.role === 'reporter') router.replace('/submit');
      else router.replace('/map');
    }
  }, [user, isLoading, roles, router]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', color: 'var(--col-text-muted)' }}>
        Loading...
      </div>
    );
  }

  if (!user) return null;
  if (user.role === 'reporter' && !user.reporter_verified) return null;
  if (roles && !roles.includes(user.role)) return null;

  return <>{children}</>;
}
