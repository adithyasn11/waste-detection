'use client';

import NotificationInbox from '@/components/NotificationInbox';
import ProtectedRoute from '@/components/ProtectedRoute';

export default function NotificationsPage() {
  return (
    <ProtectedRoute roles={['user', 'reporter', 'admin']}>
      <NotificationInbox
        title="Notifications"
        subtitle="Your inbox for system updates and report activity."
        centered
        maxWidth={860}
        padding="92px 24px 32px"
      />
    </ProtectedRoute>
  );
}
