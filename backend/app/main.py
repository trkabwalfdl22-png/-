from __future__ import annotations

from fastapi import FastAPI, Query, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from .services.data_source_manager import SeismicDataSourceManager
from .services.pwave_engine import MultiStationPWaveEngine

app = FastAPI(
    title="SEISMO IRAN API",
    description="Optional Stateless Backend API for Continuous SeedLink & P-Wave Processing",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

source_manager = SeismicDataSourceManager()
eew_engine = MultiStationPWaveEngine()


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "SEISMO IRAN FastAPI Worker"}


@app.get("/api/sources")
async def get_sources() -> dict:
    sources = await source_manager.test_sources()
    return {"sources": sources}


@app.get("/api/stations")
async def get_stations() -> dict:
    stations = await source_manager.discover_stations()
    return {"count": len(stations), "stations": stations}


@app.get("/api/eew/status")
async def get_eew_status() -> dict:
    return {
        "mode": "operational" if eew_engine.continuous_stream_connected else "experimental_disconnected",
        "continuous_stream_connected": eew_engine.continuous_stream_connected,
        "minimum_stations_required": 3,
    }


@app.post("/api/eew/travel-time")
async def travel_time(
    distance_km: float = Query(..., ge=0, le=2000),
    depth_km: float = Query(10.0, ge=0, le=700),
) -> dict:
    return eew_engine.estimate_swave_arrival(distance_km=distance_km, depth_km=depth_km)


@app.websocket("/ws/telemetry")
async def telemetry_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    sources = await source_manager.test_sources()
    await websocket.send_json({"type": "telemetry:init", "sources": sources})
    await websocket.close()
