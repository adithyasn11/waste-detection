// TODO: Implement in Phase 4 — Minimum Viable Frontend
//
// Small pill showing a waste class + confidence score.
// Colors:
//   plastic_bottle → #3b82f6 (blue)
//   plastic_bag    → #ef4444 (red)
//   general_waste  → #f59e0b (amber)
//
// Props:
//   className: 'general_waste' | 'plastic_bag' | 'plastic_bottle'
//   confidence: number   0.0–1.0

interface DetectionBadgeProps {
  className: string;
  confidence: number;
}

export default function DetectionBadge(_props: DetectionBadgeProps) {
  return null; // Implemented in Phase 4
}
