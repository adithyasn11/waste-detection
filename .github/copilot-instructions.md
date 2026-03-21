# Copilot Instructions for Waste Detection System

## Project Overview

AI-powered waste detection system using YOLOv8 for real-time image classification. Identifies three waste categories: **General Waste**, **Plastic Bag**, and **Plastic Bottle**.

**Tech Stack:**
- **Backend:** FastAPI (Python 3.8+), YOLOv8m model, Uvicorn
- **Frontend:** Next.js 16 (React 19), TypeScript, Tailwind CSS
- **ML:** Custom-trained YOLOv8 Medium on Roboflow dataset
- **Database:** Supabase (PostgreSQL) - integration planned
- **Model File:** `backend/model/best.pt` (155MB, not in git)

---

## Build, Test, and Run Commands

### Full-Stack Development

```bash
# Start both backend and frontend concurrently
npm run dev

# This runs run-dev.js which starts:
# - Backend: FastAPI on http://localhost:8000
# - Frontend: Next.js on http://localhost:3000
```

### Backend Only

```bash
cd backend

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Run FastAPI server
python main.py
# Server runs on http://0.0.0.0:8000
```

### Frontend Only

```bash
cd frontend

# Development server
npm run dev           # http://localhost:3000

# Production build
npm run build
npm run start

# Linting
npm run lint          # Runs ESLint on frontend code
```

### Installation Scripts

```bash
# Automated setup (creates venv, installs deps, creates .env)
# Windows:
.\setup.bat

# macOS/Linux:
chmod +x setup.sh
./setup.sh

# Manual install (from repo root)
npm run install:all   # Installs both backend and frontend deps
```

### Python Environment

```bash
# Backend dependencies
cd backend
pip install -r requirements.txt

# No test suite currently exists
```

---

## Architecture Overview

### High-Level Structure

```
┌─────────────────────┐
│   Next.js Frontend  │  React 19 + TypeScript + Tailwind
│   (port 3000)       │  
└──────────┬──────────┘
           │ HTTP POST /detect
           │ (multipart/form-data)
           ↓
┌─────────────────────┐
│   FastAPI Backend   │  Python + Uvicorn
│   (port 8000)       │  CORS enabled for all origins
└──────────┬──────────┘
           │
           ↓
┌─────────────────────┐
│   YOLOv8m Model     │  Custom-trained (best.pt)
│   Detection Engine  │  3 classes: general_waste, plastic_bag, plastic_bottle
└─────────────────────┘
           │
           ↓
┌─────────────────────┐
│   Local Storage     │  Uploaded images saved to backend/uploads/
│   + Supabase        │  (Supabase integration planned)
└─────────────────────┘
```

### Monorepo Layout

- **`backend/`** - FastAPI application, model inference
  - `main.py` - FastAPI app entry point, defines `/detect` endpoint
  - `model/best.pt` - Trained YOLOv8 weights (not in git)
  - `uploads/` - Uploaded images storage (served via `/uploads` route)
  - `venv/` - Python virtual environment (gitignored)
  - `app/` - Unused legacy directory (Supabase integration stubs)
- **`frontend/`** - Next.js 16 TypeScript app
  - `src/app/` - Next.js App Router pages
  - `src/components/` - React components (e.g., `Navbar.tsx`)
  - Uses Tailwind CSS v4 for styling
- **`dataset/`** - YOLOv8 training dataset (Roboflow)
  - `data.yaml` - Dataset config (3 classes, train/val/test splits)
  - `train/images/`, `valid/images/`, `test/images/` - Image datasets
- **`runs/`** - YOLOv8 training outputs (gitignored)
  - `detect/waste_v2/weights/best.pt` - Best model checkpoint
- **`yolov8m.pt`** - Base YOLOv8 Medium pretrained weights

### API Routes

**Backend (FastAPI):**
- `GET /` - Serves frontend `index.html` (legacy, not used by Next.js)
- `POST /detect` - Upload image, returns detection results
  - **Input:** `multipart/form-data` with `file` field
  - **Output:** JSON with `total_objects`, `detections`, `image_url`
- `GET /uploads/{filename}` - Static file server for uploaded images

**Frontend (Next.js):**
- `/` - Main detection UI (drag-and-drop upload)
- `/about` - About page
- `/history` - Detection history page

---

## Key Conventions

### Backend Conventions

1. **Model Loading**
   - Model loaded at app startup (global scope): `model = YOLO("model/best.pt")`
   - Runs inference in same process (no async workers)
   - Default device: CUDA if available, else CPU

2. **File Handling**
   - Uploaded images saved with UUID filenames: `{uuid}.jpg`
   - Images persisted to `backend/uploads/`
   - No automatic cleanup (images accumulate)

3. **CORS Policy**
   - `allow_origins=["*"]` - All origins allowed (dev configuration)
   - Should be restricted for production

4. **Environment Variables**
   - `.env` file in `backend/` directory (gitignored)
   - Required: `SUPABASE_URL`, `SUPABASE_KEY` (currently unused)
   - Use `.env.example` as template

### Frontend Conventions

1. **Next.js Version**
   - **IMPORTANT:** Uses Next.js 16 (bleeding edge, breaking changes)
   - Check `node_modules/next/dist/docs/` for current API docs
   - Do NOT assume APIs from older Next.js versions work

2. **File Organization**
   - App Router structure (`src/app/`)
   - Collocated CSS modules (`*.module.css`)
   - Components in `src/components/`

3. **Styling**
   - Tailwind CSS v4 (PostCSS-based, not JIT from v3)
   - Global styles in `src/app/globals.css`

### ML/Dataset Conventions

1. **Class Names**
   - Always use lowercase with underscores: `general_waste`, `plastic_bag`, `plastic_bottle`
   - Defined in `dataset/data.yaml`

2. **Training Setup**
   - Dataset from Roboflow: `water-waste-detection-bfvku` v2
   - Model evolved: YOLOv8n → YOLOv8s → YOLOv8m (4 training iterations)
   - Final model: `runs/detect/waste_v2/weights/best.pt`

3. **Model Weights**
   - Production model: `backend/model/best.pt`
   - Training checkpoints: `runs/detect/*/weights/`
   - Base weights: `yolov8m.pt` (pretrained COCO)

### Development Workflow

1. **Starting Development**
   - Use `npm run dev` from root to start both servers
   - Backend must have model weights in place (`backend/model/best.pt`)
   - Frontend proxies API requests to `http://localhost:8000`

2. **Virtual Environment**
   - Backend requires activated venv before running
   - Path: `backend/venv/Scripts/` (Windows) or `backend/venv/bin/` (Unix)

3. **Path Handling**
   - Backend uses relative paths from `backend/` directory
   - Frontend assets referenced relative to `src/app/`
   - Model path: `backend/model/best.pt` (relative to backend/main.py)

---

## Environment Setup

### Required Files Not in Git

1. **Model Weights** - `backend/model/best.pt` (155MB)
   - Download from training run or request from project owner
   - Alternative: `runs/detect/waste_v2/weights/best.pt`

2. **Environment Variables** - `backend/.env`
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_KEY=your_publishable_key
   ```

3. **Node Modules** - `frontend/node_modules/`
   - Run `cd frontend && npm install`

4. **Python Venv** - `backend/venv/`
   - Run `cd backend && python -m venv venv`

### First-Time Setup

1. Clone repository
2. Run setup script (`setup.bat` or `setup.sh`)
3. Obtain model weights file (`best.pt`)
4. Configure `.env` with Supabase credentials
5. Run `npm run dev` from project root

---

## Troubleshooting

### Common Issues

1. **"Model file not found"**
   - Ensure `backend/model/best.pt` exists
   - Check path is relative to `backend/main.py`

2. **"CUDA out of memory"**
   - Force CPU mode: `model = YOLO("model/best.pt").to('cpu')`

3. **Frontend can't reach backend**
   - Verify backend running on port 8000
   - Check CORS middleware is enabled

4. **Next.js API changes**
   - Consult `frontend/AGENTS.md` warning about Next.js 16
   - Check `node_modules/next/dist/docs/` for current docs

5. **Virtual environment not activated**
   - Windows: `backend\venv\Scripts\activate`
   - Unix: `source backend/venv/bin/activate`
   - Check for `(venv)` in terminal prompt

---

## Notes

- **Legacy Code:** `backend/app/` directory contains unused Supabase client stubs
- **Model Training:** 4 iterations documented in PROJECT_DOCUMENTATION.md
- **Frontend Evolution:** Originally plain HTML/JS, migrated to Next.js
- **Dataset:** Roboflow water waste detection v2 (CC BY 4.0 license)
- **Testing:** No automated test suite currently implemented
