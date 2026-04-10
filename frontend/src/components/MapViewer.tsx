'use client';

import { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix Leaflet's broken default icon URLs in Next.js
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
});

// Custom red icon for user's current position
const userIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f59e0b',
  medium: '#3b82f6',
  low: '#22c55e',
};

const CLASS_LABELS: Record<string, string> = {
  general_waste: 'General Waste',
  plastic_bag: 'Plastic Bag',
  plastic_bottle: 'Plastic Bottle',
};

interface Pin {
  id: string;
  latitude: number;
  longitude: number;
  primary_class?: string | null;
  severity: string;
  total_objects: number;
  thumbnail_url?: string | null;
  address?: string | null;
}

const API_URL = '/api';

// Inner component that can call useMap() — must be rendered inside MapContainer
function RecenterOnUser({ position }: { position: [number, number] | null }) {
  const map = useMap();
  const didCenter = useRef(false);
  useEffect(() => {
    if (position && !didCenter.current) {
      map.setView(position, 14, { animate: true });
      didCenter.current = true;
    }
  }, [position, map]);
  return null;
}

export default function MapViewer() {
  const [pins, setPins] = useState<Pin[]>([]);
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [locationError, setLocationError] = useState('');
  const [loading, setLoading] = useState(true);

  // Get user's real location using watchPosition for maximum accuracy.
  // Keeps refining until accuracy ≤ 20 m or 15 s elapses.
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported by your browser.');
      return;
    }

    let watchId: number | null = null;
    let bestAccuracy = Infinity;
    let settled = false;

    const stopWatch = () => {
      if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    };

    const timeout = setTimeout(() => {
      if (!settled) { settled = true; stopWatch(); }
    }, 15000);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (accuracy < bestAccuracy) {
          bestAccuracy = accuracy;
          setUserPos([latitude, longitude]);
        }
        if (accuracy <= 20 && !settled) {
          settled = true;
          clearTimeout(timeout);
          stopWatch();
        }
      },
      (err) => {
        clearTimeout(timeout);
        stopWatch();
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Map is centered on the first report.');
        } else {
          setLocationError('Could not get your location. Map is centered on the first report.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );

    return () => { clearTimeout(timeout); stopWatch(); };
  }, []);

  // Fetch report pins
  useEffect(() => {
    fetch(`${API_URL}/map/pins`, { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'success') setPins(data.pins || []);
      })
      .catch(() => {/* non-fatal */})
      .finally(() => setLoading(false));
  }, []);

  // Default center: user location → first pin → fallback world center
  const validPins = pins.filter((p) => p.latitude != null && p.longitude != null);
  const defaultCenter: [number, number] =
    userPos ??
    (validPins.length > 0
      ? [validPins[0].latitude, validPins[0].longitude]
      : [20, 0]);

  return (
    <div style={{ position: 'relative', height: '100%', width: '100%' }}>
      {locationError && (
        <div style={{
          position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
          zIndex: 1000, background: 'rgba(30,30,40,0.92)', border: '1px solid rgba(245,158,11,0.4)',
          borderRadius: 6, padding: '7px 14px',
          color: '#fbbf24', fontSize: '0.75rem', pointerEvents: 'none',
          maxWidth: 360, textAlign: 'center',
        }}>
          {locationError}
        </div>
      )}

      {loading && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%,-50%)', zIndex: 999,
          color: 'var(--col-text-muted)', fontSize: '0.85rem',
        }}>
          Loading map…
        </div>
      )}

      <MapContainer
        center={defaultCenter}
        zoom={userPos ? 14 : (validPins.length > 0 ? 12 : 3)}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Smoothly recenter once userPos is resolved */}
        <RecenterOnUser position={userPos} />

        {/* User's current location marker */}
        {userPos && (
          <Marker position={userPos} icon={userIcon}>
            <Popup>
              <div style={{ minWidth: 120, fontFamily: 'sans-serif' }}>
                <strong style={{ color: '#ef4444' }}>Your Location</strong>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Report pins */}
        {validPins.map((pin) => {
          const color = SEVERITY_COLORS[pin.severity] || '#3b82f6';
          const svgIcon = L.divIcon({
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

          return (
            <Marker key={pin.id} position={[pin.latitude, pin.longitude]} icon={svgIcon}>
              <Popup>
                <div style={{ minWidth: 170, fontFamily: 'sans-serif', lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 700, marginBottom: 4, color: '#111' }}>
                    {CLASS_LABELS[pin.primary_class || ''] || pin.primary_class || 'Waste Report'}
                  </div>
                  {pin.address && (
                    <div style={{ fontSize: '0.78rem', color: '#555', marginBottom: 6 }}>
                      {pin.address}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, fontSize: '0.78rem' }}>
                    <span style={{
                      background: color, color: '#fff', padding: '2px 8px',
                      borderRadius: 100, fontWeight: 600, fontSize: '0.7rem',
                      textTransform: 'capitalize',
                    }}>
                      {pin.severity}
                    </span>
                    <span style={{ color: '#555' }}>{pin.total_objects} object{pin.total_objects !== 1 ? 's' : ''}</span>
                  </div>
                  {pin.thumbnail_url && (
                    <img
                      src={pin.thumbnail_url}
                      alt="Report"
                      style={{ width: '100%', borderRadius: 4, marginTop: 8, objectFit: 'cover', maxHeight: 100 }}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
