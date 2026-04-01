"""
geocode_service.py — Reverse geocoding via Nominatim (OpenStreetMap).

Converts (latitude, longitude) → human-readable address string.
No API key required. Nominatim usage policy: max 1 request/second.
"""
import httpx

NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
HEADERS = {"User-Agent": "WasteVisionAI/1.0 (wastevision@example.com)"}


async def reverse_geocode(lat: float, lng: float) -> str:
    """
    Reverse-geocode coordinates to a human-readable address string.

    Returns:
        Address string, e.g. "Marine Drive, Kochi, Kerala, India".
        Falls back to "Lat {lat}, Lng {lng}" if the request fails.
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                NOMINATIM_URL,
                params={
                    "lat": lat,
                    "lon": lng,
                    "format": "json",
                    "addressdetails": 1,
                },
                headers=HEADERS,
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("display_name") or f"Lat {lat}, Lng {lng}"
    except Exception:
        return f"Lat {lat}, Lng {lng}"
