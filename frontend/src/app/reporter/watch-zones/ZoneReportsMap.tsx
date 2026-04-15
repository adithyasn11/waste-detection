'use client';

import { MapContainer, TileLayer, Circle, Marker, Popup, useMap } from 'react-leaflet';
import { useEffect } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;

// Severity → marker color
const SEV_COLOR: Record<string, string> = {
  critical: 'red',
  high: 'orange',
  medium: 'yellow',
  low: 'green',
};

function severityIcon(sev: string): L.Icon {
  const color = SEV_COLOR[sev] ?? 'violet';
  return new L.Icon({
    iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-${color}.png`,
    shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
    iconSize: [20, 33],
    iconAnchor: [10, 33],
    popupAnchor: [1, -28],
    shadowSize: [33, 33],
  });
}

const zoneIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-violet.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [22, 36],
  iconAnchor: [11, 36],
  shadowSize: [36, 36],
});

function radiusToZoom(r: number): number {
  if (r <= 200)   return 16;
  if (r <= 500)   return 15;
  if (r <= 1000)  return 14;
  if (r <= 2000)  return 13;
  if (r <= 5000)  return 12;
  if (r <= 15000) return 11;
  return 10;
}

// Auto-fit the map bounds to include all report markers + zone circle
function FitBounds({ lat, lng, radius, reports }: {
  lat: number; lng: number; radius: number;
  reports: { latitude: number; longitude: number }[];
}) {
  const map = useMap();
  useEffect(() => {
    if (reports.length === 0) {
      map.setView([lat, lng], radiusToZoom(radius));
      return;
    }
    const points: [number, number][] = [[lat, lng], ...reports.map(r => [r.latitude, r.longitude] as [number, number])];
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds.pad(0.2), { maxZoom: 16 });
  }, [lat, lng, radius, reports, map]);
  return null;
}

export interface ReportPin {
  id: string;
  latitude: number;
  longitude: number;
  severity: string;
  address: string | null;
  city: string | null;
  created_at: string;
}

interface Props {
  lat: number;
  lng: number;
  radius: number;
  reports: ReportPin[];
  onReportClick: (id: string) => void;
  height?: number;
}

export default function ZoneReportsMap({ lat, lng, radius, reports, onReportClick, height = 280 }: Props) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={radiusToZoom(radius)}
      style={{ height, width: '100%' }}
      scrollWheelZoom
      attributionControl={false}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

      {/* Auto-fit to all markers */}
      <FitBounds lat={lat} lng={lng} radius={radius} reports={reports} />

      {/* Zone boundary circle */}
      <Circle
        center={[lat, lng]}
        radius={radius}
        pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.08, weight: 2, dashArray: '6 4' }}
      />

      {/* Zone center pin */}
      <Marker position={[lat, lng]} icon={zoneIcon}>
        <Popup>Zone centre</Popup>
      </Marker>

      {/* Report pins — only those inside the zone */}
      {reports.map((r) => (
        <Marker
          key={r.id}
          position={[r.latitude, r.longitude]}
          icon={severityIcon(r.severity)}
          eventHandlers={{ click: () => onReportClick(r.id) }}
        >
          <Popup>
            <div style={{ minWidth: 160 }}>
              <strong style={{ fontSize: '0.82rem' }}>{r.address || r.city || 'Unknown location'}</strong>
              <br />
              <span style={{ fontSize: '0.74rem', textTransform: 'capitalize', opacity: 0.8 }}>{r.severity} severity</span>
              <br />
              <button
                onClick={() => onReportClick(r.id)}
                style={{ marginTop: 6, padding: '3px 10px', borderRadius: 4, border: 'none', background: '#6366f1', color: '#fff', fontSize: '0.72rem', cursor: 'pointer' }}
              >
                View full report
              </button>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
