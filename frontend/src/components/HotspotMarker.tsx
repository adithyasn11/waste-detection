// TODO: Implement in Phase 4 — Minimum Viable Frontend
//
// Leaflet circle overlay for a pollution hotspot.
// Props:
//   hotspot: Hotspot
// Behaviour:
//   - Circle sized by radius_meters
//   - Color coded by severity_score:
//       < 10  → green   (#22c55e)
//       10–30 → yellow  (#eab308)
//       30–60 → orange  (#f97316)
//       > 60  → red     (#ef4444)
//   - Pulsing animation if no active cleanup request is linked
//   - Click opens hotspot detail panel

interface HotspotMarkerProps {
  hotspot: {
    id: string;
    latitude: number;
    longitude: number;
    severity_score: number;
    radius_meters: number;
  };
}

export default function HotspotMarker(_props: HotspotMarkerProps) {
  return null; // Leaflet layer — implemented in Phase 4
}
