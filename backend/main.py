from dotenv import load_dotenv
load_dotenv()  # MUST load env vars before imports that depend on them

import os
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from starlette.middleware.base import BaseHTTPMiddleware

# ── Core routers (implemented) ──────────────────────────────────────────────
from app.routers import detect, reports, map, video_detect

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

# ── Rate Limiter ─────────────────────────────────────────────────────────────
limiter = Limiter(key_func=get_remote_address)

# ── CORS Configuration ───────────────────────────────────────────────────────
# Parse allowed origins from environment variable, fallback to localhost for dev
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
ALLOWED_ORIGINS = [origin.strip() for origin in ALLOWED_ORIGINS if origin.strip()]

app = FastAPI(
    title="WasteVision AI API",
    description="AI-powered waste detection and environmental reporting platform.",
    version="0.1.0",
    redirect_slashes=False,  # Prevent 307 redirects that drop POST bodies through proxy
)

# Attach rate limiter to app state
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


# ── Security Headers Middleware ──────────────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(self)"
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
        # Add HSTS only if running over HTTPS (check X-Forwarded-Proto or scheme)
        if request.headers.get("x-forwarded-proto") == "https" or request.url.scheme == "https":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response


app.add_middleware(SecurityHeadersMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token"],
)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_FOLDER), name="uploads")

# ── Register routers ──────────────────────────────────────────────────────────
app.include_router(detect.router)
app.include_router(video_detect.router)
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
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        reload_dirs=[".", "app", "app/routers", "app/services", "app/middleware", "app/models"],
    )
