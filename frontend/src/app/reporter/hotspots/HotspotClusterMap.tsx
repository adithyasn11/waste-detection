'use client';

import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

interface Hotspot {
  id: string;
  latitude: number;
  longitude: number;
  report_count: number;
  total_objects: number;
  worst_severity: string;
  dominant_class: string;
  address: string | null;
  city: string | null;
}

const SEVERITY_COLOR: Record<string, string> = {
  critical: '#f87171',
  high:     '#fb923c',
  medium:   '#fbbf24',
  low:      '#4ade80',
};

const CLASS_LABELS: Record<string, string> = {
  general_waste:  'General Waste',
  plastic_bag:    'Plastic Bag',
  plastic_bottle: 'Plastic Bottle',
};

function makePinIcon(color: string, size: number, label?: string) {
  const r = size / 2;
  const height = size * 1.4;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" viewBox="0 0 ${size} ${height}">
      <filter id="s"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="rgba(0,0,0,0.55)"/></filter>
      <path d="M${r} 0C${r * 0.448} 0 0 ${r * 0.448} 0 ${r}c0 ${r * 0.667} ${r} ${r * 1.714} ${r} ${r * 1.714}S${size} ${r * 1.714 + r} ${size} ${r}C${size} ${r * 0.448} ${r * 1.552} 0 ${r} 0z"
        fill="${color}" filter="url(#s)"/>
      <circle cx="${r}" cy="${r}" r="${r * 0.5}" fill="white" opacity="0.92"/>
      ${label ? `<text x="${r}" y="${r + r * 0.17}" text-anchor="middle" font-size="${r * 0.55}" font-weight="700" fill="${color}" font-family="sans-serif">${label}</text>` : ''}
    </svg>
  `.trim();
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [size, height],
    iconAnchor: [r, height],
    popupAnchor: [0, -(height + 4)],
  });
}

function FocusView({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (!done.current) {
      done.current = true;
      map.setView([lat, lng], 14, { animate: true });
    }
  }, [map, lat, lng]);
  return null;
}

interface Props {
  focusedHotspot: Hotspot;
  allHotspots: Hotspot[];
}

export default function HotspotClusterMap({ focusedHotspot, allHotspots }: Props) {
  return (
    <MapContainer
      center={[focusedHotspot.latitude, focusedHotspot.longitude]}
      zoom={13}
      style={{ width: '100%', height: '100%', minHeight: 320 }}
      scrollWheelZoom
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <FocusView lat={focusedHotspot.latitude} lng={focusedHotspot.longitude} />

      {allHotspots.map((h) => {
        const isFocused = h.id === focusedHotspot.id;
        const color = SEVERITY_COLOR[h.worst_severity] || '#888';
        const icon = isFocused
          ? makePinIcon(color, 34, String(h.report_count))
          : makePinIcon(color, 22);

        return (
          <Marker
            key={h.id}
            position={[h.latitude, h.longitude]}
            icon={icon}
            zIndexOffset={isFocused ? 1000 : 0}
          >
            <Popup>
              <div style={{ minWidth: 180, fontFamily: 'sans-serif', lineHeight: 1.5 }}>
                <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#111', marginBottom: 4 }}>
                  {h.address || h.city || `${h.latitude.toFixed(4)}, ${h.longitude.toFixed(4)}`}
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                  <span style={{
                    padding: '2px 8px', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700,
                    textTransform: 'capitalize', background: color, color: '#fff',
                  }}>{h.worst_severity}</span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#555' }}>
                  {h.report_count} report{h.report_count !== 1 ? 's' : ''} · {h.total_objects} objects
                </div>
                {h.dominant_class && (
                  <div style={{ fontSize: '0.72rem', color: '#777', marginTop: 2 }}>
                    {CLASS_LABELS[h.dominant_class] || h.dominant_class.replace(/_/g, ' ')}
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
