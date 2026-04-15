'use client';

import { useEffect, useRef } from 'react';

interface Props {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  readOnly?: boolean;
  height?: number;
}

export default function MapPicker({ lat, lng, onChange, readOnly = false, height = 240 }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const markerRef = useRef<import('leaflet').Marker | null>(null);

  useEffect(() => {
    import('leaflet').then(L => {
      if (!mapRef.current || mapInstanceRef.current) return;

      // Fix default icon paths
      delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const hasCoords = lat !== null && lng !== null;
      const initialLat = lat ?? 20.5937;
      const initialLng = lng ?? 78.9629;
      const zoom = hasCoords ? 13 : 5;

      const map = L.map(mapRef.current).setView([initialLat, initialLng], zoom);
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map);

      const marker = L.marker([initialLat, initialLng], { draggable: !readOnly }).addTo(map);
      markerRef.current = marker;

      if (!hasCoords) {
        marker.setOpacity(0);
      }

      if (readOnly) {
        map.dragging.disable();
        map.scrollWheelZoom.disable();
        map.doubleClickZoom.disable();
        map.touchZoom.disable();
        map.boxZoom.disable();
        map.keyboard.disable();
      } else {
        map.on('click', (e: import('leaflet').LeafletMouseEvent) => {
          marker.setLatLng(e.latlng);
          marker.setOpacity(1);
          onChange(e.latlng.lat, e.latlng.lng);
        });

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onChange(pos.lat, pos.lng);
        });
      }
    });

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mapInstanceRef.current && markerRef.current && lat !== null && lng !== null) {
      markerRef.current.setLatLng([lat, lng]);
      markerRef.current.setOpacity(1);
      mapInstanceRef.current.setView([lat, lng], 15);
    }
  }, [lat, lng]);

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={mapRef}
        style={{ width: '100%', height, borderRadius: 8, border: '1px solid var(--col-border)' }}
      />
      <style>{`@import url('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');`}</style>
    </div>
  );
}
