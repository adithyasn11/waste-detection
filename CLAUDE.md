# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Running the Project

### Both servers at once (recommended)
```bash
npm run dev
```
This runs `run-dev.js` which spawns the FastAPI backend (port 8000) and Next.js frontend (port 3000) concurrently. Press Ctrl+C to stop both.

### Backend only
```bash
cd backend
./venv/Scripts/python main.py        # Windows
# or: source venv/bin/activate && python main.py  (Unix)
```

### Frontend only
```bash
cd frontend
npm run dev
```

### Install all dependencies
```bash
npm run install:all
```

### Frontend lint
```bash
cd frontend
npm run lint
```

### Frontend production build
```bash
cd frontend
npm run build
```

---

## Environment Setup

Backend requires `backend/.env` (copy from `backend/.env.example`):
```
SUPABASE_URL=...
SUPABASE_KEY=...
```

The model file must be at `backend/model/best.pt` (155 MB YOLOv8m weights — not in git). Falls back to `yolov8m.pt` in the repo root if missing.

---

## Architecture

### Request Flow

```
Browser → Next.js (port 3000)
           └── /api/* rewrites → FastAPI (port 8000)   [next.config.ts]
```

All API calls from the frontend go to `/api/...` which `next.config.ts` proxies to `http://localhost:8000/...`.

### Backend (`backend/`)

- **Entry point:** `main.py` — mounts routers, configures CORS, serves `backend/uploads/` as static files at `/uploads`
- **Routers** (`app/routers/`): `detect.py`, `reports.py`, `map.py` — currently implemented. Many more are planned (see `WASTEVISION_COMPLETE_DOCUMENTATION.md`)
- **Auth middleware** (`app/middleware/auth.py`): `get_current_user()` FastAPI dependency — validates Supabase JWT via `supabase.auth.get_user(token)`
- **YOLO service** (`app/services/yolo_service.py`): Singleton that loads the model once on startup. `detect(image_path)` returns a list of `{class_name, confidence, bbox_*}` dicts
- **Supabase client** (`app/supabase_client.py`): Single shared `supabase` client instance imported by all routers
- **Schemas** (`app/models/schemas.py`): Pydantic v2 models for request/response validation

Currently active endpoints: `POST /detect/`, `GET /map/pins`, `POST /reports/submit`, `GET /` (health).

### Frontend (`frontend/src/`)

- **Framework:** Next.js 16 App Router with TypeScript
- **Path alias:** `@/*` → `src/*`
- **Styling:** Tailwind CSS v4 + CSS Modules
- **Map:** Leaflet 1.9.4 via `react-leaflet` — must be dynamically imported (`next/dynamic` with `ssr: false`) because Leaflet requires `window`
- **Existing pages:** `/` (detect), `/about`, `/history`, `/map`, `/submit`, `/auth/login`
- **Existing components:** `Navbar.tsx`, `MapViewer.tsx`

The frontend is largely a planned build — most pages listed in the documentation are stubs or not yet created.

### Database

Supabase (PostgreSQL + PostGIS + Auth + Storage). The full intended schema is in `WASTEVISION_COMPLETE_DOCUMENTATION.md` Section 5. Currently scaffolded tables: `users`, `reports`, `detections`, `map_pins`, `analytics`.

---

## Key Documentation

`WASTEVISION_COMPLETE_DOCUMENTATION.md` in the repo root is the single source of truth for the entire system design. It covers:
- All planned API endpoints per role (Admin / Reporter / User)
- Full database schema with SQL
- Every frontend page specification with layouts, components, and API calls (Section 23)
- The 11-phase development sequence (Section 24)
- ML model details, hotspot algorithm, notification system

When adding new features, check this document first — most of the system is already designed and just needs implementation.

---

## Three-Role System

Every authenticated user has exactly one role stored in `users.role`:
- `admin` — full system control
- `reporter` — can submit reports and accept cleanup jobs
- `user` — map browsing and feedback only

Role is enforced in FastAPI via `require_role(*roles)` dependency (planned — currently only `get_current_user` exists). The frontend must also gate pages using an `AuthContext` that reads the role from the JWT.

---

## ML Model

- Architecture: YOLOv8m (`ultralytics` 8.4.12)
- 3 classes: `general_waste` (0), `plastic_bag` (1), `plastic_bottle` (2)
- Confidence threshold: 0.25
- Input resolution: 768×768
- The model is loaded once as a singleton in `YOLOService` — do not reload it per-request

## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- After modifying code files in this session, run `python3 -c "from graphify.watch import _rebuild_code; from pathlib import Path; _rebuild_code(Path('.'))"` to keep the graph current
