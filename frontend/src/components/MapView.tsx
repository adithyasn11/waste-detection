// TODO: Implement in Phase 4 — Minimum Viable Frontend
// IMPORTANT: Must be loaded with next/dynamic({ ssr: false }) — Leaflet requires window
//
// Props:
//   pins: MapPin[]         — approved report pins (color = class, ring = severity)
//   hotspots: Hotspot[]    — hotspot circles (color = severity score band)
//   filters: MapFilters    — class / severity / date / overlay toggles
//   onPinClick: (id) => void
//   onHotspotClick: (id) => void
//
// Layers:
//   1. Report pins (colour = class, ring thickness = severity)
//   2. Hotspot circles (semi-transparent, colour = severity_score band)
//   3. Cleanup overlay (checkmark icon on hotspot circles with active cleanup)
//   4. Heatmap layer (toggleable)

export default function MapView() {
  // Placeholder — implemented in Phase 4
  return (
    <div style={{
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--col-card)',
      borderRadius: 'var(--r-lg)',
      color: 'var(--col-text-muted)',
      fontSize: '0.9rem',
    }}>
      Map component — coming in Phase 4
    </div>
  );
}
