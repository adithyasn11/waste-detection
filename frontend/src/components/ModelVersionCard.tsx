// TODO: Implement in Phase 6 — Admin Dashboards (admin) / Phase 7 (public)
//
// Props:
//   version: ModelVersion
//   isAdmin?: boolean   — shows Activate button if true and version is not active
//
// Displays:
//   Version name, architecture, mAP50, mAP50-95, training date
//   Active badge (green) or inactive
//   Admin-only: Activate button → PUT /admin/models/{id}/activate

interface ModelVersionCardProps {
  version: {
    id: string;
    version_name: string;
    architecture: string;
    map50?: number;
    map50_95?: number;
    is_active: boolean;
    created_at: string;
  };
  isAdmin?: boolean;
}

export default function ModelVersionCard(_props: ModelVersionCardProps) {
  return null; // Implemented in Phase 6
}
