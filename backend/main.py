from dotenv import load_dotenv
load_dotenv()  # MUST load env vars before imports that depend on them

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# ── Core routers (implemented) ──────────────────────────────────────────────
from app.routers import detect, reports, map

# ── Stub routers (Phase 2+) ──────────────────────────────────────────────────
from app.routers import auth
from app.routers import admin
from app.routers import hotspots
from app.routers import cleanup
from app.routers import notifications
from app.routers import feedback
from app.routers import model_versions
from app.routers import comments
from app.routers import watch_zones
from app.routers import campaigns
from app.routers import impact
from app.routers import trust
from app.routers import duplicates

app = FastAPI(
    title="WasteVision AI API",
    description="AI-powered waste detection and environmental reporting platform.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # Locked to production domain in Phase 11
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_FOLDER), name="uploads")

# ── Register routers ──────────────────────────────────────────────────────────
app.include_router(detect.router)
app.include_router(reports.router)
app.include_router(map.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(hotspots.router)
app.include_router(cleanup.router)
app.include_router(notifications.router)
app.include_router(feedback.router)
app.include_router(model_versions.router)
app.include_router(comments.router)
app.include_router(watch_zones.router)
app.include_router(campaigns.router)
app.include_router(impact.router)
app.include_router(trust.router)
app.include_router(duplicates.router)


@app.get("/", tags=["Health"])
def root():
    return {
        "status": "online",
        "app": "WasteVision AI API",
        "version": "0.1.0",
        "phase": "Phase 2 — ML Engine & Authentication",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
