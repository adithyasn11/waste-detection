// TODO: Implement in Phase 4 — Minimum Viable Frontend
//
// Used in: /my-reports, /reports, /admin/reports
//
// Props:
//   report: Report
//   showStatus?: boolean    — show Pending/Approved/Rejected badge
//   showActions?: boolean   — show Edit/Delete buttons
//   onClick?: () => void

interface ReportCardProps {
  report: {
    id: string;
    thumbnail_url?: string;
    primary_class?: string;
    severity: string;
    status: string;
    address?: string;
    created_at: string;
    total_objects: number;
  };
  showStatus?: boolean;
  showActions?: boolean;
  onClick?: () => void;
}

export default function ReportCard(_props: ReportCardProps) {
  return null; // Implemented in Phase 4
}
