'use client';

import { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Circle, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;

// ── Constants ─────────────────────────────────────────────────────────────────
const PIN_GROUPING_DEGREES = 0.0002; // ~22 m — same as MapViewer

const SEV_COLOR: Record<string, string> = {
  critical: '#dc2626',
  high:     '#f97316',
  medium:   '#eab308',
  low:      '#16a34a',
};

const CLASS_LABELS: Record<string, string> = {
  general_waste:   'General Waste',
  plastic_bag:     'Plastic Bag',
  plastic_bottle:  'Plastic Bottle',
};

// ── Types ─────────────────────────────────────────────────────────────────────
export interface ReportPin {
  id: string;
  latitude: number;
  longitude: number;
  severity: string;
  address: string | null;
  city: string | null;
  created_at: string;
  // optional enriched fields (present in ZoneReport)
  description?: string | null;
  estimated_waste_kg?: number | null;
  total_objects?: number | null;
  primary_class?: string | null;
  image_url?: string | null;
  reporter_name?: string | null;
}

interface PinGroup {
  key: string;
  latitude: number;
  longitude: number;
  pins: ReportPin[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function strongestSeverity(pins: ReportPin[]): string {
  const weight: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  return pins.reduce((best, p) => (weight[p.severity] ?? 0) > (weight[best] ?? 0) ? p.severity : best, 'low');
}

function radiusToZoom(r: number): number {
  if (r <= 200)   return 16;
  if (r <= 500)   return 15;
  if (r <= 1000)  return 14;
  if (r <= 2000)  return 13;
  if (r <= 5000)  return 12;
  if (r <= 15000) return 11;
  return 10;
}

// ── SVG pin icons — same design as MapViewer ─────────────────────────────────
function makePinIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40">
      <path d="M14 0C6.27 0 0 6.27 0 14c0 9.33 14 26 14 26S28 23.33 28 14C28 6.27 21.73 0 14 0z"
        fill="${color}" stroke="white" stroke-width="1.5"/>
      <circle cx="14" cy="14" r="5" fill="white" opacity="0.9"/>
    </svg>`,
    iconSize: [28, 40],
    iconAnchor: [14, 40],
    popupAnchor: [0, -42],
  });
}

function makeClusterIcon(color: string, count: number): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="width:34px;height:34px;border-radius:50%;background:${color};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;box-shadow:0 4px 14px rgba(0,0,0,0.35);">${count}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

// ── Popup content — single report ────────────────────────────────────────────
function SingleReportPopup({ pin, onView }: { pin: ReportPin; onView: (id: string) => void }) {
  const color = SEV_COLOR[pin.severity] || '#dc2626';
  const location = pin.address || pin.city || `${pin.latitude.toFixed(4)}, ${pin.longitude.toFixed(4)}`;

  return (
    <div style={{ minWidth: 240, maxWidth: 290, fontFamily: 'sans-serif', lineHeight: 1.5 }}>
      {pin.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pin.image_url} alt="" style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 6, marginBottom: 10, display: 'block' }} />
      )}
      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#111', marginBottom: 6, lineHeight: 1.3 }}>{location}</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
        <span style={{ background: color, color: '#fff', padding: '2px 9px', borderRadius: 100, fontSize: '0.7rem', fontWeight: 700, textTransform: 'capitalize' }}>
          {pin.severity}
        </span>
        {pin.total_objects != null && (
          <span style={{ fontSize: '0.74rem', color: '#555' }}>{pin.total_objects} object{pin.total_objects !== 1 ? 's' : ''}</span>
        )}
      </div>
      {pin.primary_class && (
        <div style={{ fontSize: '0.74rem', color: '#555', marginBottom: 6 }}>
          {CLASS_LABELS[pin.primary_class] || pin.primary_class.replace(/_/g, ' ')}
        </div>
      )}
      {pin.description && (
        <div style={{ fontSize: '0.76rem', color: '#444', marginBottom: 8, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {pin.description}
        </div>
      )}
      {pin.estimated_waste_kg != null && (
        <div style={{ fontSize: '0.74rem', color: '#555', marginBottom: 6 }}>Est. waste: {pin.estimated_waste_kg} kg</div>
      )}
      {pin.reporter_name && (
        <div style={{ fontSize: '0.72rem', color: '#777', marginBottom: 6 }}>By {pin.reporter_name}</div>
      )}
      <div style={{ fontSize: '0.68rem', color: '#999', marginBottom: 8 }}>
        {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}
      </div>
      <button
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onView(pin.id); }}
        style={{ width: '100%', padding: '6px', borderRadius: 6, border: 'none', background: color, color: '#fff', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}
      >
        View full report →
      </button>
    </div>
  );
}

// ── Popup content — cluster ───────────────────────────────────────────────────
function ClusterPopup({ pins, onView }: { pins: ReportPin[]; onView: (id: string) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = selectedId ? pins.find(p => p.id === selectedId) ?? null : null;

  if (selected) {
    return (
      <div style={{ minWidth: 240, maxWidth: 290, fontFamily: 'sans-serif' }}>
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelectedId(null); }}
          style={{ border: 'none', background: 'transparent', color: '#2563eb', fontSize: '0.74rem', cursor: 'pointer', padding: 0, marginBottom: 8 }}
        >
          ← Back to reports
        </button>
        <SingleReportPopup pin={selected} onView={onView} />
      </div>
    );
  }

  return (
    <div style={{ minWidth: 240, maxWidth: 290, fontFamily: 'sans-serif', lineHeight: 1.5 }}>
      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#111', marginBottom: 6 }}>
        {pins.length} reports at this location
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto', paddingRight: 2 }}>
        {pins.map((pin) => {
          const color = SEV_COLOR[pin.severity] || '#dc2626';
          const location = pin.address || pin.city || `${pin.latitude.toFixed(4)}, ${pin.longitude.toFixed(4)}`;
          return (
            <button
              key={pin.id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelectedId(pin.id); }}
              style={{ border: '1px solid #e5e7eb', borderRadius: 6, padding: '8px 10px', background: '#fff', textAlign: 'left', cursor: 'pointer' }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#111', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {location}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.74rem' }}>
                <span style={{ background: color, color: '#fff', padding: '2px 7px', borderRadius: 100, fontWeight: 600, textTransform: 'capitalize' }}>
                  {pin.severity}
                </span>
                {pin.total_objects != null && (
                  <span style={{ color: '#555' }}>{pin.total_objects} obj</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Grouped marker ────────────────────────────────────────────────────────────
function GroupedMarker({ group, onView }: { group: PinGroup; onView: (id: string) => void }) {
  const isCluster = group.pins.length > 1;
  const severity = strongestSeverity(group.pins);
  const color = SEV_COLOR[severity] || '#dc2626';
  const [popupVersion, setPopupVersion] = useState(0);

  const icon = isCluster
    ? makeClusterIcon(color, group.pins.length)
    : makePinIcon(color);

  return (
    <Marker
      position={[group.latitude, group.longitude]}
      icon={icon}
      eventHandlers={{
        mouseover: (e) => e.target.openPopup(),
        popupclose: () => setPopupVersion(v => v + 1),
      }}
    >
      <Popup closeButton={true} autoClose={true} closeOnClick={false}>
        {isCluster
          ? <ClusterPopup key={popupVersion} pins={group.pins} onView={onView} />
          : <SingleReportPopup key={popupVersion} pin={group.pins[0]} onView={onView} />
        }
      </Popup>
    </Marker>
  );
}

// ── Auto-fit bounds ───────────────────────────────────────────────────────────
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
    map.fitBounds(bounds.pad(0.25), { maxZoom: 16 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// ── Zone centre icon ──────────────────────────────────────────────────────────
const zoneCentreIcon = L.divIcon({
  className: '',
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 28 40">
    <path d="M14 0C6.27 0 0 6.27 0 14c0 9.33 14 26 14 26S28 23.33 28 14C28 6.27 21.73 0 14 0z"
      fill="#6366f1" stroke="white" stroke-width="1.5"/>
    <circle cx="14" cy="14" r="5" fill="white" opacity="0.95"/>
  </svg>`,
  iconSize: [30, 42],
  iconAnchor: [15, 42],
  popupAnchor: [0, -44],
});

// ── Main component ────────────────────────────────────────────────────────────
interface Props {
  lat: number;
  lng: number;
  radius: number;
  reports: ReportPin[];
  onReportClick: (id: string) => void;
  height?: number;
}

export default function ZoneReportsMap({ lat, lng, radius, reports, onReportClick, height = 340 }: Props) {
  // Group nearby pins — same algorithm as MapViewer
  const groups = useMemo<PinGroup[]>(() => {
    const map = new Map<string, PinGroup>();
    for (const pin of reports) {
      const gLat = Number((Math.round(pin.latitude / PIN_GROUPING_DEGREES) * PIN_GROUPING_DEGREES).toFixed(6));
      const gLng = Number((Math.round(pin.longitude / PIN_GROUPING_DEGREES) * PIN_GROUPING_DEGREES).toFixed(6));
      const key = `${gLat}:${gLng}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { key, latitude: gLat, longitude: gLng, pins: [pin] });
      } else {
        existing.pins.push(pin);
      }
    }
    return Array.from(map.values());
  }, [reports]);

  return (
    <MapContainer
      center={[lat, lng]}
      zoom={radiusToZoom(radius)}
      style={{ height, width: '100%' }}
      scrollWheelZoom
      attributionControl={false}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />

      <FitBounds lat={lat} lng={lng} radius={radius} reports={reports} />

      {/* Zone boundary circle */}
      <Circle
        center={[lat, lng]}
        radius={radius}
        pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.07, weight: 2, dashArray: '6 4' }}
      />

      {/* Zone centre pin */}
      <Marker position={[lat, lng]} icon={zoneCentreIcon}>
        <Popup>
          <div style={{ fontFamily: 'sans-serif', fontSize: '0.8rem', fontWeight: 600, color: '#111' }}>Zone centre</div>
        </Popup>
      </Marker>

      {/* Grouped report pins */}
      {groups.map((group) => (
        <GroupedMarker key={group.key} group={group} onView={onReportClick} />
      ))}
    </MapContainer>
  );
}
