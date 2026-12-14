from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import httpx

IRAN_BBOX = {
    "minlatitude": 24.0,
    "maxlatitude": 40.2,
    "minlongitude": 43.5,
    "maxlongitude": 64.0,
}


class SeismicDataSourceManager:
    """Centralized manager for FDSN, EarthScope, USGS, and Iranian seismic networks."""

    def __init__(self, irsc_url: str = "", bhrc_url: str = "") -> None:
        self.irsc_url = irsc_url
        self.bhrc_url = bhrc_url
        self.station_cache: list[dict[str, Any]] = []
        self.station_cached_at: float = 0.0

    async def test_sources(self) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        endpoints = [
            ("USGS_FEED", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"),
            ("USGS_EVENT", "https://earthquake.usgs.gov/fdsnws/event/1/version"),
            ("EARTHSCOPE_STATION", "https://service.earthscope.org/fdsnws/station/1/version"),
            ("EARTHSCOPE_WAVEFORM", "https://service.earthscope.org/fdsnws/dataselect/1/version"),
            ("FDSN_DIRECTORY", "https://www.fdsn.org/ws/networks/1/query"),
        ]

        async with httpx.AsyncClient(timeout=10.0) as client:
            for source_id, url in endpoints:
                t0 = time.perf_counter()
                try:
                    resp = await client.get(url)
                    latency_ms = int((time.perf_counter() - t0) * 1000)
                    results.append(
                        {
                            "id": source_id,
                            "endpoint": url,
                            "status": "connected" if resp.is_success else "degraded",
                            "http_status": resp.status_code,
                            "latency_ms": latency_ms,
                            "checked_at": datetime.now(timezone.utc).isoformat(),
                            "error": None if resp.is_success else f"HTTP {resp.status_code}",
                        }
                    )
                except Exception as exc:
                    results.append(
                        {
                            "id": source_id,
                            "endpoint": url,
                            "status": "disconnected",
                            "http_status": None,
                            "latency_ms": None,
                            "checked_at": datetime.now(timezone.utc).isoformat(),
                            "error": str(exc),
                        }
                    )

        results.append(
            {
                "id": "IR_I",
                "endpoint": self.irsc_url or "FDSN Network I (Authorization Required)",
                "status": "degraded" if self.irsc_url else "restricted",
                "requires_auth": True,
                "checked_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        results.append(
            {
                "id": "IR_I1",
                "endpoint": self.bhrc_url or "FDSN Network I1 (Authorization Required)",
                "status": "degraded" if self.bhrc_url else "restricted",
                "requires_auth": True,
                "checked_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        return results

    async def discover_stations(self, ttl_seconds: int = 600) -> list[dict[str, Any]]:
        if self.station_cache and (time.time() - self.station_cached_at < ttl_seconds):
            return self.station_cache

        params = {**IRAN_BBOX, "level": "station", "format": "text"}
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get("https://service.earthscope.org/fdsnws/station/1/query", params=params)
            if resp.status_code == 204:
                return []
            resp.raise_for_status()

        stations: list[dict[str, Any]] = []
        for line in resp.text.splitlines():
            if not line or line.startswith("#"):
                continue
            cols = line.split("|")
            if len(cols) < 7:
                continue
            stations.append(
                {
                    "id": f"{cols[0].strip()}.{cols[1].strip()}",
                    "network": cols[0].strip(),
                    "code": cols[1].strip(),
                    "latitude": float(cols[2]),
                    "longitude": float(cols[3]),
                    "elevation_m": float(cols[4]),
                    "name": cols[5].strip(),
                    "start_time": cols[6].strip() if len(cols) > 6 else None,
                    "end_time": cols[7].strip() if len(cols) > 7 else None,
                }
            )
        self.station_cache = stations
        self.station_cached_at = time.time()
        return stations
