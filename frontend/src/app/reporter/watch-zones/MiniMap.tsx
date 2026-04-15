'use client';

import { MapContainer, TileLayer, Circle, Marker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
});

const pinIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-violet.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [20, 33],
  iconAnchor: [10, 33],
  shadowSize: [33, 33],
});

function radiusToZoom(r: number): number {
  if (r <= 200) return 16;
  if (r <= 500) return 15;
  if (r <= 1000) return 14;
  if (r <= 2000) return 13;
  if (r <= 5000) return 12;
  return 11;
}

interface Props {
  lat: number;
  lng: number;
  radius: number;
  height?: number;
}

export default function MiniMap({ lat, lng, radius, height = 160 }: Props) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={radiusToZoom(radius)}
      style={{ height, width: '100%', borderRadius: '10px 10px 0 0' }}
      zoomControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      touchZoom={false}
      keyboard={false}
      attributionControl={false}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Circle
        center={[lat, lng]}
        radius={radius}
        pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.18, weight: 2 }}
      />
      <Marker position={[lat, lng]} icon={pinIcon} />
    </MapContainer>
  );
}
