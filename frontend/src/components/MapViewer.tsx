'use client';

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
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
  report_id?: string | null;
  latitude: number;
  longitude: number;
  primary_class?: string | null;
  severity: string;
  total_objects: number;
  thumbnail_url?: string | null;
  address?: string | null;
}

interface PinGroup {
  key: string;
  latitude: number;
  longitude: number;
  pins: Pin[];
}

// ── Phase machine ─────────────────────────────────────────────────
// tiles → waiting for first visible tile batch to load
// ready → initial map paint is complete; geolocation can continue in background
type Phase = 'tiles' | 'ready';

const API_URL = '/api';
const PINS_CACHE_KEY = 'wv_map_pins_cache_v1';
const PINS_CACHE_TTL_MS = 5 * 60 * 1000;
const PIN_GROUPING_DEGREES = 0.0002; // ~22m, helps nearby overlapping markers merge cleanly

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
      pin.report_id ?? '',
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

const SEVERITY_WEIGHT: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function strongestSeverity(pins: Pin[]): string {
  let best = 'low';
  let bestWeight = 0;
  for (const pin of pins) {
    const weight = SEVERITY_WEIGHT[pin.severity] ?? 0;
    if (weight >= bestWeight) {
      best = pin.severity;
      bestWeight = weight;
    }
  }
  return best;
}

interface ReportDetection {
  class_name: string;
  confidence: number;
}

interface ReportDetails {
  id: string;
  address?: string | null;
  description?: string | null;
  severity?: string;
  total_objects?: number;
  estimated_waste_kg?: number | null;
  created_at?: string;
  image_url?: string | null;
  detections?: ReportDetection[];
}

function ReportPopupContent({ pins, latitude, longitude }: { pins: Pin[]; latitude: number; longitude: number }) {
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [details, setDetails] = useState<ReportDetails | null>(null);

  const selectedPin = selectedPinId ? pins.find((pin) => pin.id === selectedPinId) ?? null : null;

  const openDetails = async (pin: Pin) => {
    setSelectedPinId(pin.id);
    setDetailsError('');
    setDetails(null);

    if (!pin.report_id) {
      setDetails({
        id: pin.id,
        severity: pin.severity,
        total_objects: pin.total_objects,
        image_url: pin.thumbnail_url ?? null,
        detections: [],
      });
      return;
    }

    setLoadingDetails(true);
    try {
      const res = await fetch(`${API_URL}/reports/${pin.report_id}`, { credentials: 'include', cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || 'Unable to load report details');
      setDetails(data as ReportDetails);
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Unable to load report details');
    } finally {
      setLoadingDetails(false);
    }
  };

  const backToList = () => {
    setSelectedPinId(null);
    setLoadingDetails(false);
    setDetailsError('');
    setDetails(null);
  };

  if (selectedPin) {
    const color = SEVERITY_COLORS[(details?.severity || selectedPin.severity)] || '#dc2626';
    const detectedObjects = details?.total_objects ?? selectedPin.total_objects;
    return (
      <div style={{ minWidth: 260, maxWidth: 300, fontFamily: 'sans-serif', lineHeight: 1.45 }}>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            backToList();
          }}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#2563eb',
            fontSize: '0.74rem',
            cursor: 'pointer',
            padding: 0,
            marginBottom: 8,
          }}
        >
          ← Back to reports
        </button>
        {loadingDetails ? (
          <div style={{ fontSize: '0.8rem', color: '#4b5563' }}>Loading report details…</div>
        ) : detailsError ? (
          <div style={{ fontSize: '0.8rem', color: '#dc2626' }}>{detailsError}</div>
        ) : (
          <div>
            <div style={{ fontWeight: 700, marginBottom: 6, color: '#111' }}>
              {CLASS_LABELS[selectedPin.primary_class || ''] || selectedPin.primary_class || 'Waste Report'}
            </div>
            <div style={{ display: 'flex', gap: 8, fontSize: '0.76rem', marginBottom: 8 }}>
              <span style={{
                background: color, color: '#fff', padding: '2px 8px',
                borderRadius: 100, fontWeight: 600, textTransform: 'capitalize',
              }}>
                {details?.severity || selectedPin.severity}
              </span>
              <span style={{ color: '#555' }}>
                {detectedObjects} object{detectedObjects !== 1 ? 's' : ''}
              </span>
            </div>
            <div style={{ fontSize: '0.73rem', color: '#6b7280', marginBottom: 8 }}>
              {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </div>
            {details?.address && (
              <div style={{ fontSize: '0.78rem', color: '#374151', marginBottom: 8 }}>
                {details.address}
              </div>
            )}
            {details?.description && (
              <div style={{ fontSize: '0.78rem', color: '#374151', marginBottom: 8 }}>
                {details.description}
              </div>
            )}
            {typeof details?.estimated_waste_kg === 'number' && (
              <div style={{ fontSize: '0.76rem', color: '#374151', marginBottom: 8 }}>
                Estimated waste: {details.estimated_waste_kg} kg
              </div>
            )}
            {details?.created_at && (
              <div style={{ fontSize: '0.72rem', color: '#6b7280', marginBottom: 8 }}>
                Reported: {new Date(details.created_at).toLocaleString()}
              </div>
            )}
            {Array.isArray(details?.detections) && details.detections.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#4b5563', marginBottom: 4 }}>Detections</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 110, overflowY: 'auto' }}>
                  {details.detections.slice(0, 10).map((det, i) => (
                    <div key={`${det.class_name}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#374151' }}>
                      <span>{CLASS_LABELS[det.class_name] || det.class_name.replace(/_/g, ' ')}</span>
                      <span>{Math.round(det.confidence * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(details?.image_url || selectedPin.thumbnail_url) && (
              <img
                src={details?.image_url || selectedPin.thumbnail_url || ''}
                alt="Report"
                style={{ width: '100%', borderRadius: 4, objectFit: 'cover', maxHeight: 120 }}
                onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              />
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ minWidth: 240, maxWidth: 290, fontFamily: 'sans-serif', lineHeight: 1.45 }}>
      <div style={{ fontWeight: 700, marginBottom: 6, color: '#111' }}>
        {pins.length} report{pins.length !== 1 ? 's' : ''} at this location
      </div>
      <div style={{ fontSize: '0.74rem', color: '#666', marginBottom: 8 }}>
        {latitude.toFixed(6)}, {longitude.toFixed(6)}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 230, overflowY: 'auto', paddingRight: 2 }}>
        {pins.map((pin) => {
          const pinColor = SEVERITY_COLORS[pin.severity] || '#dc2626';
          return (
            <button
              type="button"
              key={pin.id}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void openDetails(pin);
              }}
              style={{
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                padding: '8px 10px',
                background: '#fff',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#111', marginBottom: 4 }}>
                {CLASS_LABELS[pin.primary_class || ''] || pin.primary_class || 'Waste Report'}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.74rem' }}>
                <span style={{
                  background: pinColor, color: '#fff', padding: '2px 7px',
                  borderRadius: 100, fontWeight: 600, textTransform: 'capitalize',
                }}>
                  {pin.severity}
                </span>
                <span style={{ color: '#555' }}>
                  {pin.total_objects} object{pin.total_objects !== 1 ? 's' : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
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

function ClosePopupsOnMapClick() {
  const map = useMapEvents({
    click: (e) => {
      const rawTarget = e.originalEvent?.target;
      const target = rawTarget instanceof Element ? rawTarget : null;
      // Ignore clicks inside popup content or on marker icons.
      if (
        target?.closest('.leaflet-popup') ||
        target?.closest('.leaflet-marker-icon') ||
        target?.closest('.leaflet-marker-shadow')
      ) {
        return;
      }
      map.closePopup();
    },
  });
  return null;
}

function GroupedPinMarker({ group }: { group: PinGroup }) {
  const isStacked = group.pins.length > 1;
  const dominantSeverity = strongestSeverity(group.pins);
  const color = SEVERITY_COLORS[dominantSeverity] || '#dc2626';
  const [popupOpenVersion, setPopupOpenVersion] = useState(0);

  const markerIcon = isStacked
    ? L.divIcon({
      className: '',
      html: `<div style="width:34px;height:34px;border-radius:50%;background:${color};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;box-shadow:0 4px 14px rgba(0,0,0,0.35);">${group.pins.length}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      popupAnchor: [0, -18],
    })
    : L.divIcon({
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
    <Marker
      position={[group.latitude, group.longitude]}
      icon={markerIcon}
      eventHandlers={{
        mouseover: (e) => e.target.openPopup(),
        popupclose: () => setPopupOpenVersion((v) => v + 1),
      }}
    >
      <Popup closeButton={true} autoClose={true} closeOnClick={false}>
        <ReportPopupContent
          key={popupOpenVersion}
          pins={group.pins}
          latitude={group.latitude}
          longitude={group.longitude}
        />
      </Popup>
    </Marker>
  );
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

    if (cached) {
      setPins(cached.pins);
    }
    // Always refresh once so newly submitted reports appear immediately.
    syncPinsFromBackend();

    const intervalId = setInterval(() => {
      syncPinsFromBackend();
    }, PINS_CACHE_TTL_MS);

    return () => clearInterval(intervalId);
  }, [syncPinsFromBackend]);

  const validPins = pins.filter(p => p.latitude != null && p.longitude != null);
  const groupedPins = useMemo<PinGroup[]>(() => {
    const grouped = new Map<string, PinGroup>();
    for (const pin of validPins) {
      const lat = Number((Math.round(pin.latitude / PIN_GROUPING_DEGREES) * PIN_GROUPING_DEGREES).toFixed(6));
      const lng = Number((Math.round(pin.longitude / PIN_GROUPING_DEGREES) * PIN_GROUPING_DEGREES).toFixed(6));
      const key = `${lat}:${lng}`;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, { key, latitude: lat, longitude: lng, pins: [pin] });
      } else {
        existing.pins.push(pin);
      }
    }
    return Array.from(grouped.values());
  }, [validPins]);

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
        <ClosePopupsOnMapClick />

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

        {groupedPins.map((group) => (
          <GroupedPinMarker key={group.key} group={group} />
        ))}
      </MapContainer>
    </div>
  );
}
