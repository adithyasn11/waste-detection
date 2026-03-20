# 🗑️ Waste Detection System — Comprehensive Project Documentation

> **Project Name:** Waste Detection System  
> **Repository:** `adithyasn11/waste-detection`  
> **Tech Stack:** Python · FastAPI · YOLOv8 · Supabase · HTML/CSS/JS  
> **Last Updated:** March 20, 2026  

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Architecture](#system-architecture)
3. [Technology Stack Breakdown](#technology-stack-breakdown)
4. [Directory Structure & File Manifest](#directory-structure--file-manifest)
5. [Backend Deep Dive](#backend-deep-dive)
6. [Frontend Deep Dive](#frontend-deep-dive)
7. [Machine Learning Pipeline](#machine-learning-pipeline)
8. [Dataset Analysis](#dataset-analysis)
9. [Training History & Model Evolution](#training-history--model-evolution)
10. [API Reference](#api-reference)
11. [Infrastructure & DevOps](#infrastructure--devops)
12. [Security Architecture](#security-architecture)
13. [Current Feature Inventory](#current-feature-inventory)
14. [Known Limitations & Technical Debt](#known-limitations--technical-debt)
15. [Future Roadmap](#future-roadmap)
16. [Appendix](#appendix)

---

## Executive Summary

The **Waste Detection System** is an AI-powered environmental monitoring application that leverages computer vision to classify waste objects in uploaded images. Built on a custom-trained **YOLOv8 Medium** model, the system identifies three categories of waste—**General Waste**, **Plastic Bags**, and **Plastic Bottles**—with real-time inference served through a **FastAPI** REST API. The project incorporates a drag-and-drop web frontend and is architected to integrate with **Supabase** for cloud-based data persistence, making it suitable for environmental monitoring, smart city waste management, and educational research.

> [!IMPORTANT]
> This project underwent **4 iterative training experiments** to reach its current model performance, evolving from `YOLOv8n` → `YOLOv8s` → `YOLOv8m` with progressive hyperparameter tuning.

---

## System Architecture

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph Client["🖥️ Frontend Layer"]
        UI["HTML/CSS/JS SPA<br/>index.html"]
        DND["Drag & Drop<br/>Upload Handler"]
        PREVIEW["Image Preview<br/>Engine"]
        RESULTS["Results<br/>Renderer"]
    end

    subgraph Server["⚙️ Backend Layer"]
        FASTAPI["FastAPI Server<br/>uvicorn @ :8000"]
        CORS["CORS Middleware<br/>Allow All Origins"]
        UPLOAD["File Upload<br/>Handler"]
        STATIC["Static File<br/>Server /uploads"]
    end

    subgraph ML["🧠 ML Inference Layer"]
        YOLO["YOLOv8m Model<br/>best.pt (155MB)"]
        DETECT["Detection Pipeline<br/>Bounding Box Extraction"]
        CLASSES["Class Mapping<br/>3 Waste Categories"]
    end

    subgraph Storage["💾 Storage Layer"]
        LOCAL["Local Filesystem<br/>uploads/ directory"]
        SUPABASE["Supabase<br/>PostgreSQL + Auth"]
    end

    subgraph Data["📊 Dataset Layer"]
        ROBOFLOW["Roboflow Dataset<br/>water-waste-detection v2"]
        TRAIN_IMG["Training Set<br/>~2,100 images"]
        VAL_IMG["Validation Set<br/>~300 images"]
        TEST_IMG["Test Set<br/>~120 images"]
    end

    UI -->|"HTTP POST /detect"| FASTAPI
    FASTAPI --> CORS
    FASTAPI --> UPLOAD
    UPLOAD -->|"Save to disk"| LOCAL
    UPLOAD -->|"Run inference"| YOLO
    YOLO --> DETECT
    DETECT --> CLASSES
    CLASSES -->|"JSON Response"| UI
    FASTAPI --> STATIC
    STATIC -->|"Serve images"| UI

    FASTAPI -.->|"Future integration"| SUPABASE
    ROBOFLOW --> TRAIN_IMG
    ROBOFLOW --> VAL_IMG
    ROBOFLOW --> TEST_IMG

    style Client fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style Server fill:#16213e,stroke:#764ba2,color:#e0e0ff
    style ML fill:#0f3460,stroke:#e94560,color:#e0e0ff
    style Storage fill:#1a1a2e,stroke:#00b4d8,color:#e0e0ff
    style Data fill:#16213e,stroke:#06d6a0,color:#e0e0ff
```

### Request-Response Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant F as FastAPI Server
    participant D as Disk Storage
    participant M as YOLOv8 Model

    U->>U: Select/Drop image file
    U->>U: Generate local preview (FileReader)
    U->>F: POST /detect (multipart/form-data)
    F->>F: Generate UUID filename
    F->>D: Save image as {uuid}.jpg
    F->>M: model(file_path)
    M->>M: Run inference @ 640px
    M-->>F: results[0].boxes
    F->>F: Extract class names + confidence
    F-->>U: JSON {total_objects, detections[], image_url}
    U->>U: Render detection cards
```

---

## Technology Stack Breakdown

### Backend Technologies

| Technology | Version | Role | Why Chosen |
|:---|:---|:---|:---|
| **Python** | 3.10+ | Core runtime | ML ecosystem compatibility, rapid prototyping |
| **FastAPI** | 0.128.5 | Web framework | Async support, auto-generated docs, type validation |
| **Uvicorn** | 0.40.0 | ASGI server | High-performance async server for FastAPI |
| **Ultralytics** | 8.4.12 | YOLOv8 framework | State-of-the-art object detection, easy API |
| **PyTorch** | 2.10.0 | Deep learning engine | GPU-accelerated inference, model backbone |
| **TorchVision** | 0.25.0 | Vision utilities | Image transformations, pretrained backbones |
| **OpenCV** | 4.13.0 | Image processing | Image I/O, preprocessing pipeline |
| **Supabase** | 2.27.3 | Cloud database (BaaS) | PostgreSQL, Auth, real-time subscriptions |
| **python-dotenv** | 1.2.1 | Env management | Secure credential loading from [.env](file:///d:/waste%20management/backend/.env) |
| **Pillow** | 12.1.0 | Image manipulation | Additional image format support |
| **NumPy** | 2.2.6 | Numerical computing | Tensor operations, array manipulation |
| **SciPy** | 1.15.3 | Scientific computing | Statistical functions for ML pipeline |
| **Matplotlib** | 3.10.8 | Visualization | Training metrics plotting |

### Frontend Technologies

| Technology | Version | Role |
|:---|:---|:---|
| **Next.js** | 15 | React framework — App Router, SSR, API proxy rewrites |
| **React** | 19 | UI component model, client-side interactivity |
| **TypeScript** | 5+ | Type safety across all components and pages |
| **CSS Modules** | — | Scoped, component-level styling — no Tailwind |
| **Inter (Google Fonts)** | — | Premium typography via `@import` |

### Infrastructure

| Technology | Role |
|:---|:---|
| **Git** | Version control |
| **Roboflow** | Dataset sourcing, annotation, preprocessing |
| **Supabase Cloud** | Database-as-a-Service (future) |

---

## Directory Structure & File Manifest

```
waste-management/                          # Project root
│
├── 📄 .gitignore                          # 126 lines — Comprehensive ignore rules
│                                          # Covers: .env, venv, __pycache__, *.pt,
│                                          # runs/, dataset/, uploads/, node_modules/
│
├── 📄 README.md                           # 290 lines — Primary project documentation
│                                          # Setup guide, troubleshooting, API reference
│
├── 📄 SETUP_GUIDE.md                      # 136 lines — Platform-specific setup instructions
│                                          # Windows PowerShell, macOS, Linux guides
│
├── 📄 PRE_CLONE_CHECKLIST.md              # 109 lines — Pre-requisites for new developers
│                                          # System reqs, Supabase account, model weights
│
├── 📄 setup.bat                           # 68 lines — Windows automated setup script
│                                          # Creates venv, installs deps, creates .env
│
├── 📄 setup.sh                            # 68 lines — Unix automated setup script
│                                          # Mirrors setup.bat for macOS/Linux
│
├── 📄 yolov8m.pt                          # ~52 MB — Base YOLOv8 Medium pretrained weights
│                                          # COCO-pretrained, used as training starting point
│
├── 📂 backend/                            # Python backend service
│   ├── 📄 main.py                         # 69 lines — Entry point & FastAPI application
│   │                                      # Routes: GET /, POST /detect
│   │                                      # Model loading, CORS, static file serving
│   │
│   ├── 📄 requirements.txt               # 81 packages — Pinned dependency versions
│   │                                      # Includes: fastapi, ultralytics, torch, supabase
│   │
│   ├── 📄 .env                            # Active environment variables (NOT in git)
│   │                                      # SUPABASE_URL, SUPABASE_KEY
│   │
│   ├── 📄 .env.example                    # Template for environment variables
│   │
│   ├── 📂 app/                            # Application module (scaffolded, not yet used)
│   │   ├── 📄 main.py                     # 0 bytes — Placeholder (empty)
│   │   ├── 📄 supabase_client.py          # 0 bytes — Placeholder for Supabase integration
│   │   └── 📄 yolo_service.py             # 0 bytes — Placeholder for YOLO service abstraction
│   │
│   ├── 📂 model/                          # Production model weights
│   │   └── 📄 best.pt                     # ~155 MB — Best trained YOLOv8m weights
│   │
│   ├── 📂 uploads/                        # Runtime image storage
│   │   └── (12 uploaded .jpg files)       # UUID-named uploaded images from API usage
│   │
│   └── 📂 venv/                           # Python virtual environment (not in git)
│
├── 📂 dataset/                            # Roboflow-sourced training dataset
│   ├── 📄 data.yaml                       # 13 lines — Dataset config for YOLOv8
│   │                                      # nc: 3, names: [general_waste, plastic_bag, plastic_bottle]
│   │
│   ├── 📄 README.dataset.txt              # Dataset attribution & license info
│   ├── 📄 README.roboflow.txt             # Roboflow export metadata
│   │                                      # 2,521 total images, 640x640, YOLOv8 format
│   │
│   ├── 📂 train/                          # Training split
│   │   ├── 📂 images/                     # ~2,100 annotated images
│   │   ├── 📂 labels/                     # YOLO-format .txt label files
│   │   └── 📄 labels.cache               # 1.6 MB — Ultralytics label cache
│   │
│   ├── 📂 valid/                          # Validation split
│   │   ├── 📂 images/                     # ~300 annotated images
│   │   ├── 📂 labels/                     # YOLO-format .txt label files
│   │   └── 📄 labels.cache               # 318 KB — Ultralytics label cache
│   │
│   └── 📂 test/                           # Test split
│       ├── 📂 images/                     # ~120 annotated images
│       └── 📂 labels/                     # YOLO-format .txt label files
│
├── 📂 runs/                               # Training experiment outputs
│   └── 📂 detect/
│       ├── 📂 train/                      # Experiment 1 — YOLOv8n, 50 epochs, 640px
│       │   ├── 📄 args.yaml               # Training configuration snapshot
│       │   ├── 📄 labels.jpg              # Class distribution visualization
│       │   └── 📂 weights/                # Saved model checkpoints
│       │
│       ├── 📂 train2/                     # Experiment 2 — YOLOv8n, 50 epochs, batch 8
│       │   ├── 📄 args.yaml               # Training configuration snapshot
│       │   ├── 📄 results.csv             # 50 epochs of metrics
│       │   └── 📂 weights/                # Saved model checkpoints
│       │
│       ├── 📂 train3/                     # Experiment 3 — YOLOv8s, 100 epochs, 768px
│       │   ├── 📄 args.yaml               # Training configuration snapshot
│       │   ├── 📄 results.csv             # 100 epochs of metrics
│       │   └── 📂 weights/                # Saved model checkpoints
│       │
│       └── 📂 waste_v2/                   # Experiment 4 (PRODUCTION) — YOLOv8m, 150 epochs
│           ├── 📄 args.yaml               # Final production training config
│           ├── 📄 results.csv             # 122 epochs of detailed metrics
│           ├── 📄 labels.jpg              # Class distribution visualization
│           ├── 📄 train_batch0.jpg         # Training batch sample visualization
│           ├── 📄 train_batch1.jpg         # Training batch sample visualization
│           ├── 📄 train_batch2.jpg         # Training batch sample visualization
│           └── 📂 weights/
│               ├── 📄 best.pt             # 155 MB — Best epoch weights (prod)
│               └── 📄 last.pt             # 155 MB — Final epoch weights
│
└── 📂 frontend/                           # Web frontend
    └── 📄 index.html                      # 368 lines — Complete SPA
                                           # Upload UI, preview, results display
```

---

## Backend Deep Dive

### Entry Point — [main.py](file:///d:/waste%20management/backend/main.py)

The entire backend currently lives in a single **69-line** file. It is a monolithic FastAPI application that handles everything from model loading to API routing.

#### Application Bootstrap Sequence

```mermaid
graph LR
    A["load_dotenv()"] --> B["FastAPI()"]
    B --> C["Add CORS Middleware"]
    C --> D["YOLO('model/best.pt')"]
    D --> E["os.makedirs('uploads')"]
    E --> F["Mount /uploads static"]
    F --> G["Register routes"]
    G --> H["uvicorn.run(:8000)"]
```

#### Key Components

**1. CORS Configuration**
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],       # ⚠️ Allows ALL origins (dev mode)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```
> [!WARNING]
> The current CORS policy uses wildcard origins (`*`), which is appropriate for development but must be restricted for any production deployment.

**2. Model Loading**
```python
model = YOLO("model/best.pt")
```
- Model is loaded **at startup** (cold-start latency ~3-5 seconds)
- The [best.pt](file:///d:/waste%20management/backend/model/best.pt) file is **155 MB** (YOLOv8m architecture)
- Model remains in memory for the lifetime of the process
- Defaults to GPU if CUDA is available, otherwise CPU

**3. Image Upload & Detection Pipeline**
```python
@app.post("/detect")
async def detect_image(file: UploadFile = File(...)):
    file_id = str(uuid.uuid4())              # Generate unique filename
    file_path = f"{UPLOAD_FOLDER}/{file_id}.jpg"
    
    with open(file_path, "wb") as buffer:     # Save to disk
        shutil.copyfileobj(file.file, buffer)
    
    results = model(file_path)                # Run YOLOv8 inference
    
    detections = []
    for box in results[0].boxes:              # Extract bounding boxes
        detections.append({
            "class": model.names[int(box.cls)],
            "confidence": float(box.conf)
        })
    
    return {
        "total_objects": len(detections),
        "detections": detections,
        "image_url": f"/uploads/{file_id}.jpg"
    }
```

**4. Static File Serving**
- The root endpoint (`GET /`) serves the frontend [index.html](file:///d:/waste%20management/frontend/index.html) directly
- The `/uploads` path is mounted as a static directory for serving processed images

### Scaffolded Modules (Not Yet Implemented)

The `backend/app/` directory contains three **empty placeholder files** that represent the intended modular architecture:

| File | Intended Purpose | Current State |
|:---|:---|:---|
| `app/main.py` | Refactored FastAPI routes | **Empty** |
| `app/supabase_client.py` | Supabase database integration | **Empty** |
| `app/yolo_service.py` | YOLO model abstraction layer | **Empty** |

> [!NOTE]
> These placeholders indicate a planned refactoring from the current monolithic `backend/main.py` into a proper modular architecture with separation of concerns.

### Dependencies Analysis

The project has **81 pinned dependencies** in `requirements.txt`. Here's a categorized breakdown:

```mermaid
pie title Dependency Categories
    "Deep Learning (torch, ultralytics)" : 8
    "Web Framework (fastapi, uvicorn, starlette)" : 5
    "Supabase SDK" : 7
    "Image Processing (opencv, pillow)" : 2
    "Data Science (numpy, scipy, matplotlib)" : 5
    "Utilities & Tooling" : 15
    "Transitive Dependencies" : 39
```

#### Notable Dependencies

| Package | Size Impact | Notes |
|:---|:---|:---|
| `torch 2.10.0` | ~2 GB | Largest dependency; GPU support |
| `ultralytics 8.4.12` | ~50 MB | YOLOv8 framework |
| `supabase 2.27.3` | ~5 MB | Full Supabase client (auth, storage, functions, realtime) |
| `opencv-python 4.13.0` | ~60 MB | Image reading and processing |
| `polars 1.38.1` | ~20 MB | Data processing (likely a transitive dep) |

---

## Frontend Deep Dive

### Architecture — [index.html](file:///d:/waste%20management/frontend/index.html)

The frontend is a **368-line single-file SPA** (Single Page Application) combining HTML structure, CSS styling, and JavaScript logic in one file.

#### UI Component Hierarchy

```mermaid
graph TD
    ROOT["<div class='container'>"]
    ROOT --> TITLE["<h1> Waste Detection"]
    ROOT --> SUBTITLE["<p class='subtitle'>"]
    ROOT --> UPLOAD["<div class='upload-area'>"]
    ROOT --> LOADING["<div class='loading'>"]
    ROOT --> ERROR["<div class='error'>"]
    ROOT --> PREVIEW["<div class='preview-section'>"]
    
    UPLOAD --> ICON["📸 Icon"]
    UPLOAD --> TEXT["Upload Text"]
    UPLOAD --> HINT["Format Hint"]
    UPLOAD --> INPUT["<input type='file'>"]
    
    LOADING --> SPINNER["CSS Spinner Animation"]
    
    PREVIEW --> IMG["<img> Preview"]
    PREVIEW --> RESULTS["<div class='results'>"]
    PREVIEW --> RESET["Reset Button"]
    
    RESULTS --> COUNT["Total Count Badge"]
    RESULTS --> LIST["Detection Cards List"]
```

#### Visual Design System

| Property | Value | Context |
|:---|:---|:---|
| **Primary Gradient** | `#667eea → #764ba2` | Background, buttons, accents |
| **Card Background** | `#ffffff` | Main container |
| **Result Background** | `#f8f9ff` | Detection results area |
| **Border Radius** | `20px` (container), `15px` (cards), `25px` (buttons) | Rounded aesthetic |
| **Font Family** | `'Segoe UI', Tahoma, Geneva, Verdana, sans-serif` | System fonts |
| **Box Shadow** | `0 20px 60px rgba(0,0,0,0.3)` | Card elevation |
| **Confidence Badge** | `#667eea` with white text, `20px` border-radius | Pill-shaped |

#### JavaScript Feature Map

```mermaid
graph LR
    subgraph Events["Event Handlers"]
        CLICK["Click Upload Area"]
        CHANGE["File Input Change"]
        DRAGOVER["Drag Over"]
        DRAGLEAVE["Drag Leave"]
        DROP["Drop File"]
    end
    
    subgraph Functions["Core Functions"]
        HANDLE["handleFile()"]
        UPLOAD_FN["uploadAndDetect()"]
        DISPLAY["displayResults()"]
        SHOW_ERR["showError()"]
        RESET_FN["resetUpload()"]
    end
    
    CLICK --> HANDLE
    CHANGE --> HANDLE
    DROP --> HANDLE
    HANDLE --> UPLOAD_FN
    UPLOAD_FN --> DISPLAY
    UPLOAD_FN --> SHOW_ERR
    
    style Events fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style Functions fill:#16213e,stroke:#764ba2,color:#e0e0ff
```

**Key JavaScript Behaviors:**

1. **File Validation**: Checks `file.type.startsWith('image/')` before processing
2. **Instant Preview**: Uses `FileReader.readAsDataURL()` for immediate client-side preview
3. **Async Upload**: `fetch()` with `FormData` to `POST /detect`
4. **Error Handling**: 5-second auto-dismissing error notifications
5. **State Management**: CSS class toggling (`active` class) for show/hide transitions
6. **Confidence Display**: Converts float (0-1) to percentage with 1 decimal precision

---

## Machine Learning Pipeline

### Model Architecture

```mermaid
graph TD
    subgraph YOLOv8m["YOLOv8 Medium Architecture"]
        INPUT["Input Image<br/>768 × 768 × 3"] --> BACKBONE
        
        subgraph BACKBONE["CSPDarknet53 Backbone"]
            CONV1["Conv + BN + SiLU"]
            C2F1["C2f Block (×3)"]
            C2F2["C2f Block (×6)"]
            C2F3["C2f Block (×6)"]
            C2F4["C2f Block (×3)"]
            SPPF["SPPF Module"]
        end
        
        BACKBONE --> NECK
        
        subgraph NECK["PAN-FPN Neck"]
            UP1["Upsample + Concat"]
            UP2["Upsample + Concat"]
            DN1["Downsample + Concat"]
            DN2["Downsample + Concat"]
        end
        
        NECK --> HEAD
        
        subgraph HEAD["Detection Head"]
            P3["P3 Detection<br/>Small Objects"]
            P4["P4 Detection<br/>Medium Objects"]
            P5["P5 Detection<br/>Large Objects"]
            NMS["Non-Max Suppression<br/>IoU: 0.7"]
        end
        
        HEAD --> OUTPUT["Detections<br/>class + confidence + bbox"]
    end
    
    style YOLOv8m fill:#0f0f1a,stroke:#e94560,color:#e0e0ff
    style BACKBONE fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style NECK fill:#16213e,stroke:#764ba2,color:#e0e0ff
    style HEAD fill:#0f3460,stroke:#06d6a0,color:#e0e0ff
```

### Model Specifications

| Parameter | Value |
|:---|:---|
| **Architecture** | YOLOv8 Medium (yolov8m) |
| **Parameters** | ~25.9M |
| **GFLOPs** | ~79.3 |
| **Model Size** | 155 MB (best.pt) |
| **Input Resolution** | 768 × 768 (training), 640 × 640 (inference default) |
| **Output Classes** | 3 |
| **NMS IoU Threshold** | 0.7 |
| **Max Detections** | 300 per image |

### Detection Classes

| Class ID | Class Name | Description |
|:---|:---|:---|
| 0 | `general_waste` | Non-specific waste items, debris, mixed refuse |
| 1 | `plastic_bag` | Plastic bags, shopping bags, packaging bags |
| 2 | `plastic_bottle` | PET bottles, water bottles, plastic containers |

---

## Dataset Analysis

### Source Information

| Property | Value |
|:---|:---|
| **Platform** | [Roboflow Universe](https://universe.roboflow.com/water-garbage-detection/water-waste-detection-bfvku/dataset/2) |
| **Workspace** | `water-garbage-detection` |
| **Project** | `water-waste-detection-bfvku` |
| **Version** | 2 |
| **License** | CC BY 4.0 |
| **Export Date** | February 8, 2026 |
| **Annotation Format** | YOLOv8 (normalized bounding boxes) |

### Dataset Statistics

| Split | Images | Purpose |
|:---|:---|:---|
| **Training** | ~2,100 | Model weight optimization |
| **Validation** | ~300 | Hyperparameter tuning & early stopping |
| **Test** | ~120 | Final evaluation (held out) |
| **Total** | **~2,521** | — |

### Preprocessing Applied

| Step | Details |
|:---|:---|
| Auto-orientation | EXIF-orientation stripping |
| Resize | 640 × 640 (Stretch) |
| Augmentation | None applied at dataset level (handled by YOLOv8 during training) |

### Label Format

Each image has a corresponding `.txt` label file in YOLO format:
```
<class_id> <x_center> <y_center> <width> <height>
```
All coordinates are normalized (0.0 - 1.0) relative to image dimensions.

---

## Training History & Model Evolution

The model went through **4 distinct training experiments**, each progressively improving the architecture, hyperparameters, and training duration.

### Experiment Comparison Matrix

| Parameter | `train` (Exp 1) | `train2` (Exp 2) | `train3` (Exp 3) | `waste_v2` (Exp 4) ✅ |
|:---|:---|:---|:---|:---|
| **Model** | YOLOv8**n** (nano) | YOLOv8**n** (nano) | YOLOv8**s** (small) | YOLOv8**m** (medium) |
| **Epochs** | 50 | 50 | 100 | **150** |
| **Batch Size** | 16 | 8 | 6 | **8** |
| **Image Size** | 640px | 640px | 768px | **768px** |
| **Cosine LR** | ❌ | ❌ | ❌ | ✅ |
| **Close Mosaic** | Epoch 40 | Epoch 40 | Disabled | **Epoch 135** |
| **Patience** | 100 | 100 | 100 | **40** |
| **Device** | GPU 0 | GPU 0 | GPU 0 | GPU 0 |
| **Pretrained** | ✅ (COCO) | ✅ (COCO) | ✅ (COCO) | ✅ (COCO) |
| **AMP** | ✅ | ✅ | ✅ | ✅ |

### Evolution Strategy

```mermaid
graph LR
    E1["Experiment 1<br/>YOLOv8n · 50ep · 640px<br/>Baseline"] -->|"Reduce batch size"| E2
    E2["Experiment 2<br/>YOLOv8n · 50ep · 640px<br/>batch=8"] -->|"Scale up model + resolution"| E3
    E3["Experiment 3<br/>YOLOv8s · 100ep · 768px<br/>Larger model"] -->|"Final scale-up + cosine LR"| E4
    E4["Experiment 4 ✅<br/>YOLOv8m · 150ep · 768px<br/>PRODUCTION MODEL"]
    
    style E1 fill:#2d1b69,stroke:#667eea,color:#e0e0ff
    style E2 fill:#2d1b69,stroke:#667eea,color:#e0e0ff
    style E3 fill:#1b4332,stroke:#06d6a0,color:#e0e0ff
    style E4 fill:#6b1d1d,stroke:#e94560,color:#fff
```

### Production Model Training Metrics (waste_v2)

The production model trained for **122 epochs** (early stopped at patience=40 from peak) out of a maximum 150:

| Metric | Epoch 1 | Epoch 60 | Epoch 122 (Final) | Best |
|:---|:---|:---|:---|:---|
| **mAP50** | 0.179 | 0.470 | 0.480 | **0.533** (Ep 111) |
| **mAP50-95** | 0.099 | 0.298 | 0.310 | **0.355** (Ep 111) |
| **Precision** | 0.243 | 0.416 | 0.585 | 0.774 (Ep 59) |
| **Recall** | 0.285 | 0.486 | 0.449 | 0.578 (Ep 75) |
| **Train Box Loss** | 1.327 | 0.985 | 0.751 | 0.739 (↓) |
| **Train Cls Loss** | 2.174 | 0.908 | 0.538 | 0.538 (↓) |
| **Val Box Loss** | 1.620 | 1.306 | 1.304 | 1.284 (↓) |
| **Val Cls Loss** | 2.635 | 1.360 | 1.413 | 1.290 (↓) |

### Training Configuration Details (Production)

```yaml
# Key hyperparameters for waste_v2
optimizer: auto              # SGD with auto-tuned parameters
lr0: 0.01                   # Initial learning rate
lrf: 0.01                   # Final learning rate factor
cos_lr: true                # Cosine annealing schedule
momentum: 0.937             # SGD momentum
weight_decay: 0.0005        # L2 regularization
warmup_epochs: 3.0          # Linear warmup
warmup_momentum: 0.8        # Warmup momentum
warmup_bias_lr: 0.1         # Warmup bias learning rate

# Loss weights
box: 7.5                    # Bounding box regression loss weight
cls: 0.5                    # Classification loss weight
dfl: 1.5                    # Distribution focal loss weight

# Augmentation
hsv_h: 0.015                # Hue shift ±1.5%
hsv_s: 0.7                  # Saturation shift ±70%
hsv_v: 0.4                  # Value shift ±40%
translate: 0.1              # Translation ±10%
scale: 0.5                  # Scale ±50%
fliplr: 0.5                 # Horizontal flip 50%
mosaic: 1.0                 # Mosaic augmentation always
erasing: 0.4                # Random erasing 40%
auto_augment: randaugment   # Random augmentation policy
```

---

## API Reference

### Base URL
```
http://localhost:8000
```

### Endpoints

#### `GET /` — Serve Frontend

| Property | Value |
|:---|:---|
| **Method** | GET |
| **Path** | `/` |
| **Response** | HTML file (`frontend/index.html`) |
| **Content-Type** | `text/html` |

#### `POST /detect` — Run Waste Detection

| Property | Value |
|:---|:---|
| **Method** | POST |
| **Path** | `/detect` |
| **Content-Type** | `multipart/form-data` |
| **Body** | `file` — Image file (JPG, PNG, JPEG) |

**Request:**
```bash
curl -X POST "http://localhost:8000/detect" \
  -F "file=@/path/to/waste_image.jpg"
```

**Response Schema:**
```json
{
  "total_objects": 3,
  "detections": [
    {
      "class": "plastic_bottle",
      "confidence": 0.9521
    },
    {
      "class": "plastic_bag",
      "confidence": 0.8734
    },
    {
      "class": "general_waste",
      "confidence": 0.7892
    }
  ],
  "image_url": "/uploads/a1b2c3d4-e5f6-7890-abcd-ef1234567890.jpg"
}
```

**Response Fields:**

| Field | Type | Description |
|:---|:---|:---|
| `total_objects` | `integer` | Number of waste objects detected |
| `detections` | `array` | List of detection objects |
| `detections[].class` | `string` | Waste category: `general_waste`, `plastic_bag`, or `plastic_bottle` |
| `detections[].confidence` | `float` | Detection confidence score (0.0 - 1.0) |
| `image_url` | `string` | Relative URL path to the uploaded image |

#### `GET /uploads/{filename}` — Serve Uploaded Images

| Property | Value |
|:---|:---|
| **Method** | GET |
| **Path** | `/uploads/{uuid}.jpg` |
| **Response** | Static image file |
| **Content-Type** | `image/jpeg` |

---

## Infrastructure & DevOps

### Environment Configuration

```mermaid
graph TD
    subgraph ENV["Environment Variables"]
        URL["SUPABASE_URL<br/>PostgreSQL connection"]
        KEY["SUPABASE_KEY<br/>Publishable (anon) key"]
    end
    
    subgraph FILES["Configuration Files"]
        DOT_ENV[".env<br/>Active secrets (gitignored)"]
        DOT_EX[".env.example<br/>Template (committed)"]
        DATA_YAML["data.yaml<br/>Dataset paths + classes"]
        ARGS["args.yaml<br/>Training hyperparameters"]
    end
    
    DOT_EX -->|"cp/copy"| DOT_ENV
    DOT_ENV -->|"load_dotenv()"| URL
    DOT_ENV -->|"load_dotenv()"| KEY
```

### Setup Scripts

Both `setup.bat` (Windows) and `setup.sh` (Unix) follow the same 5-step pipeline:

```
Step 1 → Check Python installation
Step 2 → Create virtual environment (backend/venv)
Step 3 → Activate virtual environment
Step 4 → Install requirements.txt
Step 5 → Create .env from .env.example (if missing)
```

### Server Runtime

| Property | Value |
|:---|:---|
| **ASGI Server** | Uvicorn |
| **Host** | `0.0.0.0` (all interfaces) |
| **Port** | `8000` |
| **Workers** | 1 (default) |
| **Auto-Reload** | Not configured |

---

## Security Architecture

### Current Security Posture

| Aspect | Status | Details |
|:---|:---|:---|
| **API Keys in Git** | ✅ Protected | `.env` is in `.gitignore` |
| **CORS Policy** | ⚠️ Wide Open | `allow_origins=["*"]` — needs restriction |
| **Input Validation** | ⚠️ Minimal | No file size limits, no format validation on server |
| **Authentication** | ❌ None | API is fully public, no auth required |
| **Rate Limiting** | ❌ None | No request throttling |
| **HTTPS** | ❌ None | HTTP only (dev mode) |
| **File Upload Security** | ⚠️ Basic | UUID naming prevents path traversal, but no virus/malware scanning |
| **Secret Rotation** | ⚠️ Manual | No automated key rotation |

> [!CAUTION]
> The `.env` file containing **live Supabase credentials** exists in the workspace. These credentials should be rotated if the repository is ever made public.

---

## Current Feature Inventory

### ✅ Implemented Features

| # | Feature | Module | Description |
|:---|:---|:---|:---|
| 1 | **Image Upload** | Frontend | Click-to-upload and drag-and-drop file input |
| 2 | **Instant Preview** | Frontend | Client-side image preview before server processing |
| 3 | **AI Detection** | Backend | YOLOv8m inference on uploaded images |
| 4 | **Multi-Object Detection** | Backend | Detects multiple waste objects in a single image |
| 5 | **Confidence Scores** | Backend | Per-object confidence percentage display |
| 6 | **3-Class Classification** | ML Model | General waste, plastic bag, plastic bottle |
| 7 | **REST API** | Backend | FastAPI with JSON responses |
| 8 | **Static File Serving** | Backend | Uploaded images accessible via URL |
| 9 | **Cross-Origin Support** | Backend | CORS middleware for frontend-backend communication |
| 10 | **Auto Setup Scripts** | DevOps | `setup.bat` and `setup.sh` for one-command setup |
| 11 | **Environment Template** | DevOps | `.env.example` for secure credential management |
| 12 | **Comprehensive Docs** | Docs | README, Setup Guide, Pre-Clone Checklist |
| 13 | **Loading Animation** | Frontend | CSS spinner during inference |
| 14 | **Error Handling** | Frontend | Auto-dismissing error notifications |
| 15 | **Upload Reset** | Frontend | "Upload Another Image" button for new detection |

### ⏳ Partially Implemented

| # | Feature | Status | Details |
|:---|:---|:---|:---|
| 1 | **Supabase Integration** | Scaffolded | SDK installed, `.env` configured, `supabase_client.py` placeholder exists but empty |
| 2 | **Modular Backend** | Scaffolded | `app/` directory with empty `main.py`, `yolo_service.py`, `supabase_client.py` |

---

## Known Limitations & Technical Debt

### Architecture Issues

| Issue | Severity | Description |
|:---|:---|:---|
| **Monolithic Backend** | 🟡 Medium | All logic in a single 69-line `main.py` — no separation of concerns |
| **No Service Layer** | 🟡 Medium | Model inference, file handling, and API logic are tightly coupled |
| **Global Model Loading** | 🟡 Medium | Model loaded as module-level global variable — no dependency injection |
| **Synchronous Inference** | 🔴 High | `model(file_path)` blocks the async event loop — will cause timeouts under load |

### Frontend Issues

| Issue | Severity | Description |
|:---|:---|:---|
| **Single-File Architecture** | 🟡 Medium | All 368 lines (HTML + CSS + JS) in one file — hard to maintain |
| **No Framework** | 🟢 Low | Vanilla JS is fine for current scope but limits scalability |
| **No Responsive Testing** | 🟡 Medium | Mobile layout exists but may not handle all screen sizes |
| **Hardcoded API URL** | 🟡 Medium | `const API_URL = 'http://localhost:8000'` — not configurable |
| **No Bounding Box Visualization** | 🟡 Medium | Detections are shown as text cards, not overlaid on the image |

### ML/Model Issues

| Issue | Severity | Description |
|:---|:---|:---|
| **Only 3 Classes** | 🟡 Medium | Limited waste taxonomy — misses paper, metal, glass, e-waste |
| **No Bounding Box Data Returned** | 🟡 Medium | API returns class + confidence but not bbox coordinates |
| **No Confidence Threshold** | 🟢 Low | All detections returned regardless of confidence |
| **No Model Version Management** | 🟡 Medium | No MLflow, wandb, or versioning system for model tracking |
| **Large Model Size** | 🟢 Low | 155 MB model — fine for server, too large for edge/mobile |

### Infrastructure Issues

| Issue | Severity | Description |
|:---|:---|:---|
| **No Deployment Pipeline** | 🔴 High | No Docker, CI/CD, or cloud deployment configuration |
| **No Image Cleanup** | 🟡 Medium | Uploaded images persist indefinitely in `uploads/` |
| **No Logging** | 🟡 Medium | No structured logging for debugging or monitoring |
| **No Health Checks** | 🟢 Low | No `/health` endpoint for monitoring |
| **No Tests** | 🔴 High | Zero unit, integration, or end-to-end tests |

---

## Future Roadmap

> [!TIP]
> The items below are organized by priority tiers. Each item includes the architectural impact and the files/modules that would need to be created or modified.

### 🔴 Phase 1 — Core Infrastructure (Priority: Critical)

#### 1.1 Backend Modularization
Refactor the monolithic `backend/main.py` into a proper package structure with separation of concerns.

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI app factory pattern
│   ├── config.py             # Pydantic settings management
│   ├── dependencies.py       # Dependency injection (model, db)
│   ├── routers/
│   │   ├── __init__.py
│   │   ├── detection.py      # /detect endpoints
│   │   ├── health.py         # /health, /readiness endpoints
│   │   └── history.py        # Detection history CRUD
│   ├── services/
│   │   ├── __init__.py
│   │   ├── yolo_service.py   # Model loading + inference
│   │   ├── storage_service.py # File upload + cleanup
│   │   └── db_service.py     # Supabase CRUD operations
│   ├── models/
│   │   ├── __init__.py
│   │   ├── detection.py      # Pydantic response models
│   │   └── schemas.py        # Request/response schemas
│   └── middleware/
│       ├── __init__.py
│       └── logging.py        # Request logging middleware
├── tests/
│   ├── __init__.py
│   ├── test_detection.py
│   ├── test_yolo_service.py
│   └── conftest.py           # Fixtures
└── main.py                   # Entry point (uvicorn runner)
```

#### 1.2 Supabase Database Integration
Implement the connection to Supabase for persisting detection history.

**Database Schema Design:**
```sql
-- detections table
CREATE TABLE detections (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    image_url TEXT NOT NULL,
    image_path TEXT NOT NULL,
    total_objects INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB
);

-- detection_items table
CREATE TABLE detection_items (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    detection_id UUID REFERENCES detections(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    confidence FLOAT NOT NULL,
    bbox_x FLOAT,
    bbox_y FLOAT,
    bbox_width FLOAT,
    bbox_height FLOAT
);

-- analytics views
CREATE VIEW daily_waste_stats AS
SELECT
    DATE(created_at) as detection_date,
    COUNT(*) as total_scans,
    SUM(total_objects) as total_objects_detected,
    COUNT(DISTINCT di.class_name) as unique_classes
FROM detections d
LEFT JOIN detection_items di ON d.id = di.detection_id
GROUP BY DATE(created_at);
```

#### 1.3 Async Inference Pipeline
Wrap model inference in a thread pool executor to prevent blocking the async event loop.

```python
# Proposed implementation
import asyncio
from concurrent.futures import ThreadPoolExecutor

executor = ThreadPoolExecutor(max_workers=2)

async def run_detection(file_path: str):
    loop = asyncio.get_event_loop()
    results = await loop.run_in_executor(executor, model, file_path)
    return results
```

#### 1.4 Bounding Box API Response
Extend the API to return full bounding box coordinates for visualization.

```json
{
  "detections": [
    {
      "class": "plastic_bottle",
      "confidence": 0.95,
      "bbox": {
        "x1": 120, "y1": 80,
        "x2": 340, "y2": 420
      }
    }
  ]
}
```

---

### 🟠 Phase 2 — Enhanced Frontend (Priority: High)

#### 2.1 Bounding Box Visualization
Overlay detected bounding boxes directly on the uploaded image using HTML5 Canvas.

**Features:**
- Color-coded boxes per waste class
- Confidence labels on each box
- Interactive hover/click to highlight specific detections
- Zoom & pan support for large images

#### 2.2 Detection History Dashboard
A paginated dashboard showing all past detections with filtering and search.

**Components:**
- Detection history table with thumbnails
- Class filter dropdown
- Date range picker
- Export to CSV functionality
- Statistics cards (total scans, most common waste type, etc.)

#### 2.3 Real-Time Camera Feed
WebRTC-based live camera input for real-time waste detection.

**Architecture:**
```mermaid
graph LR
    CAM["Webcam Stream"] --> CANVAS["Canvas Capture"]
    CANVAS -->|"Frame every 2s"| WS["WebSocket"]
    WS --> YOLO["YOLOv8 Inference"]
    YOLO --> OVERLAY["BBox Overlay"]
    OVERLAY --> DISPLAY["Live Display"]
```

#### 2.4 Multi-Language Support (i18n)
Internationalization for the UI to support multiple languages.

---

### 🟡 Phase 3 — Advanced Features (Priority: Medium)

> [!NOTE]
> The current **YOLOv8m model is frozen** — no retraining or model changes are planned. All future ML work focuses on how we **use** and **present** the existing model's output, not on modifying the model itself.

#### 3.1 Supabase-Backed Detection History
Connect the history page (already built in Next.js) to real Supabase data.

**API routes to create:**
```typescript
// src/app/api/detections/route.ts
GET  /api/detections          → Paginated history list from Supabase
DELETE /api/detections/:id    → Remove a detection record
```

**Supabase tables:**
```sql
CREATE TABLE detections (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  image_url TEXT,
  total_objects INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE detection_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  detection_id UUID REFERENCES detections(id),
  class_name TEXT,
  confidence FLOAT
);
```

#### 3.2 Batch Image Processing API
Accept multiple images in a single request for bulk detection without retraining.

```
POST /detect/batch
Content-Type: multipart/form-data
files: [image1.jpg, image2.jpg, ...]
```

#### 3.3 Configurable Confidence Threshold
Expose confidence and NMS IoU thresholds as API query params (no model changes needed).

```
POST /detect?min_confidence=0.5&iou_threshold=0.45
```

Frontend slider in the detect page to let users tune these thresholds interactively.

#### 3.4 Real-Time Camera Detection
WebRTC-based live webcam input — captures frames every 2s and sends to `/detect`.

```mermaid
graph LR
    CAM["Webcam Stream"] --> CANVAS["Canvas Capture"]
    CANVAS -->|"Frame every 2s"| DETECT["/detect API"]
    DETECT --> OVERLAY["BBox Overlay"]
    OVERLAY --> DISPLAY["Live Display"]
```

#### 3.5 Analytics Dashboard Page
A `/analytics` page showing aggregated insights from detection history:
- Waste type distribution (pie / donut chart)
- Detection volume over time (line chart)
- Average confidence trends
- Top waste hotspots if geo-tagged

Library: **Recharts** or **Chart.js** (lightweight, no extra backend needed).

---

### 🟢 Phase 4 — Production & Deployment (Priority: Long-term)

#### 4.1 Dockerization

```dockerfile
# Proposed Dockerfile
FROM python:3.10-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY frontend/ /app/frontend/
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

```yaml
# docker-compose.yml
version: '3.8'
services:
  api:
    build: .
    ports:
      - "8000:8000"
    env_file: backend/.env
    volumes:
      - uploads:/app/uploads
    deploy:
      resources:
        reservations:
          devices:
            - capabilities: [gpu]

volumes:
  uploads:
```

#### 4.2 CI/CD Pipeline

```mermaid
graph LR
    PUSH["Git Push"] --> LINT["Linting<br/>ruff, mypy"]
    LINT --> TEST["Unit Tests<br/>pytest"]
    TEST --> BUILD["Docker Build"]
    BUILD --> SCAN["Security Scan<br/>trivy"]
    SCAN --> DEPLOY_STG["Deploy Staging"]
    DEPLOY_STG --> E2E["E2E Tests"]
    E2E --> DEPLOY_PROD["Deploy Production"]
```

#### 4.3 Cloud Deployment Options

| Platform | Pros | Complexity |
|:---|:---|:---|
| **Railway** | Simple, auto-deploy from Git | Low |
| **Render** | Free tier, Docker support | Low |
| **AWS ECS/Fargate** | Scalable, GPU support | High |
| **Google Cloud Run** | Serverless, auto-scaling | Medium |
| **Azure Container Instances** | GPU-enabled containers | Medium |
| **Hugging Face Spaces** | ML model hosting, free GPU | Low |

#### 4.4 Monitoring & Observability Stack

| Layer | Tool | Purpose |
|:---|:---|:---|
| **Logging** | Structlog + Logfire | Structured JSON logs |
| **Metrics** | Prometheus + Grafana | API latency, model inference time |
| **Tracing** | OpenTelemetry | Request tracing across services |
| **Alerts** | PagerDuty / Slack | Error rate & latency alerts |
| **Model Monitoring** | Evidently AI | Data drift, prediction drift |

#### 4.5 Authentication & Authorization
Implement user authentication using Supabase Auth:

- Email/password registration
- OAuth providers (Google, GitHub)
- JWT-based API authentication
- Role-based access control (admin, user, viewer)
- API key management for programmatic access

#### 4.6 Rate Limiting & Caching

```python
# Redis-based rate limiting & caching
from fastapi_limiter import FastAPILimiter
from redis import asyncio as aioredis

@app.on_event("startup")
async def startup():
    redis = await aioredis.from_url("redis://localhost:6379")
    await FastAPILimiter.init(redis)

@app.post("/detect")
@limiter.limit("10/minute")  # 10 detections per minute per IP
async def detect_image(...):
    # Check cache for identical image hash
    image_hash = hashlib.md5(file_bytes).hexdigest()
    cached = await redis.get(f"detection:{image_hash}")
    if cached:
        return json.loads(cached)
    ...
```

#### 4.7 Mobile Application
Build companion mobile apps for field use:

| Platform | Framework | Features |
|:---|:---|:---|
| **iOS + Android** | React Native / Flutter | Camera capture, offline inference (TFLite), history sync |
| **Progressive Web App** | Service Workers | Offline capability, installable |

#### 4.8 IoT & Smart Bin Integration
Connect with smart waste bins and sensors:

```mermaid
graph TD
    BIN["Smart Waste Bin<br/>Camera + Sensors"] -->|"MQTT"| BROKER["Message Broker"]
    BROKER --> API["Detection API"]
    API --> DB["Supabase DB"]
    DB --> DASHBOARD["Monitoring Dashboard"]
    BIN -->|"Fill Level"| BROKER
    DASHBOARD -->|"Collection Routes"| FLEET["Fleet Management"]
```

#### 4.9 Gamification & Community Features
- Waste collection leaderboards
- Environmental impact tracking
- Community clean-up event coordination
- Reward points for waste reporting
- Social sharing of detection results

#### 4.10 Advanced Analytics
- Waste hotspot mapping (heatmaps)
- Temporal trend analysis
- Waste composition reporting
- Environmental impact calculator (CO₂ equivalent)
- Municipal dashboard for city waste management

---

## Appendix

### A. Environment Setup Quick Reference

```bash
# Clone & Setup
git clone <repo-url> && cd waste-management

# Windows
.\setup.bat

# macOS/Linux
chmod +x setup.sh && ./setup.sh

# Configure
cp backend/.env.example backend/.env
# Edit .env with Supabase credentials

# Run
npm run dev
# (Unifies FastAPI + Next.js in one terminal)
curl http://localhost:8000/
curl -X POST http://localhost:8000/detect -F "file=@image.jpg"
```

### B. Model Performance Summary (Best Epoch)

| Metric | Value |
|:---|:---|
| mAP50 | **0.533** |
| mAP50-95 | **0.355** |
| Precision | 0.605 |
| Recall | 0.529 |
| Training Time | ~12,947 seconds (~3.6 hours) |

### C. File Size Summary

| Component | Size |
|:---|:---|
| Production Model (`best.pt`) | 155 MB |
| Base Model (`yolov8m.pt`) | 52 MB |
| Dataset (all splits) | ~2,521 images |
| Frontend | 11 KB |
| Backend Code | < 5 KB |
| Total Repository (excl. gitignored) | ~80 MB |

### D. Key Decision Log

| Decision | Rationale |
|:---|:---|
| **YOLOv8m over YOLOv8n** | Better accuracy for 3-class detection; acceptable latency for server deployment |
| **FastAPI over Flask/Django** | Async support, auto-docs, modern Python features, better performance |
| **Supabase over raw PostgreSQL** | BaaS convenience, auth + storage + realtime built-in |
| **Next.js 15 + App Router** | Multi-page SPA with TypeScript, CSS Modules, SSR support, and API proxy rewrites to FastAPI |
| **768px training resolution** | Higher resolution improves small object detection (waste debris) |
| **Cosine LR schedule** | Smoother convergence vs. step decay, better final performance |
| **UUID filenames** | Prevents path traversal attacks, avoids filename collisions |

---

> **Document Version:** 1.0.0  
> **Generated:** March 20, 2026  
> **Author:** AI-Assisted Documentation Engine  
> **Repository:** `adithyasn11/waste-detection`
]]>
