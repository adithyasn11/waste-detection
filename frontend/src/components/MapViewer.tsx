'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Leaflet config fix for Next.js missing marker icon URLs
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png'
});

const API_URL = '/api';

export default function MapViewer() {
  const [pins, setPins] = useState<{ id: string; latitude: number; longitude: number; primary_class?: string; severity: string; total_objects: number }[]>([]);

  useEffect(() => {
    // Fetch pins from FastAPI backend map endpoint deployed in phase 2/3
    fetch(`${API_URL}/map/pins`, {
      credentials: 'include',
    })
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success') {
          setPins(data.pins);
        }
      })
      .catch(err => console.error("Could not fetch map pins:", err));
  }, []);

  return (
    <MapContainer 
      center={[12.9716, 77.5946]} 
      zoom={12} 
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer 
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      
      {pins.filter((pin) => pin.latitude != null && pin.longitude != null).map((pin) => (
        <Marker key={pin.id} position={[pin.latitude, pin.longitude]}>
          <Popup>
            <div style={{ minWidth: '150px' }}>
              <strong>{pin.primary_class || "Analysis Pending"}</strong>
              <hr style={{ margin: '8px 0', border: 'none', borderTop: '1px solid #ccc' }} />
              <p style={{ margin: '4px 0' }}>Severity: <strong>{pin.severity}</strong></p>
              <p style={{ margin: '4px 0' }}>Objects Found: <strong>{pin.total_objects}</strong></p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
