// TODO: Implement in Phase 7 — Community & Public Pages
//
// Inline on /reports/[id] page.
// Props:
//   detectionId: string
//   onSubmit: () => void
//
// UI:
//   Per-detection: 👍 Correct / 👎 Wrong radio
//   If Wrong → dropdown: select correct class + optional comment
//   Submits POST /feedback

interface FeedbackFormProps {
  detectionId: string;
  onSubmit?: () => void;
}

export default function FeedbackForm(_props: FeedbackFormProps) {
  return (
    <div style={{ color: 'var(--col-text-muted)', fontSize: '0.85rem' }}>
      Feedback form — coming in Phase 7
    </div>
  );
}
