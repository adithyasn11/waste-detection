'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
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

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#dc2626',
  high: '#f97316',
  medium: '#eab308',
  low: '#16a34a',
};

const CLASS_LABELS: Record<string, string> = {
  general_waste:   'General Waste',
  plastic_bag:     'Plastic Bag',
  plastic_bottle:  'Plastic Bottle',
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

// ── Phase machine ─────────────────────────────────────────────────
// tiles → waiting for first visible tile batch to load
// ready → initial map paint is complete; geolocation can continue in background
type Phase = 'tiles' | 'ready';

const API_URL = '/api';
const PINS_CACHE_KEY = 'wv_map_pins_cache_v1';
const PINS_CACHE_TTL_MS = 5 * 60 * 1000;

interface PinCachePayload {
  pins: Pin[];
  cachedAt: number;
  fingerprint: string;
}

function createPinsFingerprint(pins: Pin[]): string {
  return pins
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .map((pin) => [
      pin.id,
      pin.latitude,
      pin.longitude,
      pin.primary_class ?? '',
      pin.severity,
      pin.total_objects,
      pin.thumbnail_url ?? '',
      pin.address ?? '',
    ].join('|'))
    .join('::');
}

function readPinsCache(): PinCachePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PINS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinCachePayload>;
    if (!Array.isArray(parsed.pins) || typeof parsed.cachedAt !== 'number') return null;
    return {
      pins: parsed.pins as Pin[],
      cachedAt: parsed.cachedAt,
      fingerprint: typeof parsed.fingerprint === 'string' ? parsed.fingerprint : createPinsFingerprint(parsed.pins as Pin[]),
    };
  } catch {
    return null;
  }
}

function writePinsCache(pins: Pin[]) {
  if (typeof window === 'undefined') return;
  try {
    const payload: PinCachePayload = {
      pins,
      cachedAt: Date.now(),
      fingerprint: createPinsFingerprint(pins),
    };
    window.localStorage.setItem(PINS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // non-fatal cache write failure
  }
}

// ── Smoothly recentre map once we have the user's coordinates ─────
function RecenterOnUser({ position }: { position: [number, number] | null }) {
  const map = useMap();
  const centred = useRef(false);
  useEffect(() => {
    if (position && !centred.current) {
      centred.current = true;
      map.setView(position, 14, { animate: true });
    }
  }, [position, map]);
  return null;
}

interface MapViewerProps {
  /** Called once the map is fully centred on the user and tiles are loaded */
  onReady?: () => void;
}

export default function MapViewer({ onReady }: MapViewerProps) {
  const [pins,          setPins]          = useState<Pin[]>([]);
  const [userPos,       setUserPos]       = useState<[number, number] | null>(null);
  const [locationError, setLocationError] = useState('');
  const [phase,         setPhase]         = useState<Phase>('tiles');

  // Prevent onReady from firing more than once
  const readyFiredRef  = useRef(false);
  // Safety-net timer — show map even if tile events are delayed
  const safetyRef      = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Safety timeout ───────────────────────────────────────────────
  useEffect(() => {
    safetyRef.current = setTimeout(() => setPhase('ready'), 8_000);
    return () => {
      if (safetyRef.current) clearTimeout(safetyRef.current);
    };
  }, []);

  // ── Fire onReady once phase reaches 'ready' ──────────────────────
  useEffect(() => {
    if (phase === 'ready' && !readyFiredRef.current) {
      readyFiredRef.current = true;
      if (safetyRef.current) clearTimeout(safetyRef.current);
      onReady?.();
    }
  }, [phase, onReady]);

  // ── Called by TileLayer's load event ────────────────────────────
  // Fires whenever all tiles in the current viewport finish loading.
  // This controls first paint readiness; geolocation refinement continues after.
  const handleTilesLoad = useCallback(() => {
    setPhase('ready');
  }, []);

  const syncPinsFromBackend = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/map/pins`, { credentials: 'include', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.status !== 'success' || !Array.isArray(data.pins)) return;

      const nextPins = data.pins as Pin[];
      const nextFingerprint = createPinsFingerprint(nextPins);
      const cached = readPinsCache();

      if (!cached || cached.fingerprint !== nextFingerprint) {
        setPins(nextPins);
      }
      writePinsCache(nextPins);
    } catch {
      // non-fatal
    }
  }, []);

  // ── Geolocation ─────────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported by your browser.');
      return;
    }

    let watchId: number | null = null;
    let bestAccuracy = Infinity;
    let settled = false;

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(geoTimeout);
      stopWatch();
    };

    const geoTimeout = setTimeout(() => settle(), 15_000);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        if (accuracy < bestAccuracy) {
          bestAccuracy = accuracy;
          setUserPos([latitude, longitude]);
        }
        if (accuracy <= 20) settle();
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Map centred on nearest report.');
        } else {
          setLocationError('Could not get your location. Map centred on nearest report.');
        }
        settle();
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );

    return () => {
      clearTimeout(geoTimeout);
      stopWatch();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Fetch report pins ────────────────────────────────────────────
  useEffect(() => {
    const cached = readPinsCache();
    const now = Date.now();
    const cacheFresh = !!cached && (now - cached.cachedAt) < PINS_CACHE_TTL_MS;

    if (cached) {
      setPins(cached.pins);
    }
    if (!cacheFresh) {
      syncPinsFromBackend();
    }

    const intervalId = setInterval(() => {
      syncPinsFromBackend();
    }, PINS_CACHE_TTL_MS);

    return () => clearInterval(intervalId);
  }, [syncPinsFromBackend]);

  const validPins = pins.filter(p => p.latitude != null && p.longitude != null);
  const defaultCenter: [number, number] =
    userPos ??
    (validPins.length > 0 ? [validPins[0].latitude, validPins[0].longitude] : [20, 0]);
  const defaultZoom = userPos ? 14 : validPins.length > 0 ? 12 : 3;

  return (
    <div style={{ position: 'relative', height: '100%', width: '100%' }}>
      {locationError && (
        <div style={{
          position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
          zIndex: 1000, background: 'rgba(30,30,40,0.92)',
          border: '1px solid rgba(201,169,110,0.4)', borderRadius: 6,
          padding: '7px 14px', color: 'var(--col-primary)', fontSize: '0.75rem',
          pointerEvents: 'none', maxWidth: 360, textAlign: 'center',
        }}>
          {locationError}
        </div>
      )}

      <MapContainer
        center={defaultCenter}
        zoom={defaultZoom}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ load: handleTilesLoad }}
        />

        {/* Recentre + trigger new tile load once user position is known */}
        <RecenterOnUser position={userPos} />

        {userPos && (
          <Marker
            position={userPos}
            icon={L.divIcon({
              className: '',
              html: `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 28 40">
                <path d="M14 0C6.27 0 0 6.27 0 14c0 9.33 14 26 14 26S28 23.33 28 14C28 6.27 21.73 0 14 0z"
                  fill="#dc2626" stroke="white" stroke-width="1.5"/>
                <circle cx="14" cy="14" r="5" fill="white" opacity="0.95"/>
              </svg>`,
              iconSize: [30, 42],
              iconAnchor: [15, 42],
              popupAnchor: [0, -42],
            })}
          >
            <Popup>
              <div style={{ minWidth: 120, fontFamily: 'sans-serif' }}>
                <strong style={{ color: 'var(--col-primary)' }}>Your Location</strong>
              </div>
            </Popup>
          </Marker>
        )}

        {validPins.map((pin) => {
          const color = SEVERITY_COLORS[pin.severity] || '#dc2626';
          const svgIcon = L.divIcon({
            className: '',
            html: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40">
              <path d="M14 0C6.27 0 0 6.27 0 14c0 9.33 14 26 14 26S28 23.33 28 14C28 6.27 21.73 0 14 0z"
                fill="${color}" stroke="white" stroke-width="1.5"/>
              <circle cx="14" cy="14" r="5" fill="white" opacity="0.9"/>
            </svg>`,
            iconSize:    [28, 40],
            iconAnchor:  [14, 40],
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
                    <span style={{ color: '#555' }}>
                      {pin.total_objects} object{pin.total_objects !== 1 ? 's' : ''}
                    </span>
                  </div>
                  {pin.thumbnail_url && (
                    <img
                      src={pin.thumbnail_url}
                      alt="Report"
                      style={{ width: '100%', borderRadius: 4, marginTop: 8, objectFit: 'cover', maxHeight: 100 }}
                      onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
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
