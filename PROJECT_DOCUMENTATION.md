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

## Future Roadmap — Detailed Feature Plans

> [!TIP]
> This roadmap has been enhanced with **detailed architectural diagrams, implementation specifications, and clear scopes** for each feature. Features are prioritized based on value, feasibility, and dependencies.

---

## 📋 Feature Planning Overview

### Current State Assessment

**✅ What We Have Now:**
- Basic image upload and detection via POST /detect
- Real-time YOLOv8m inference (3 classes)
- Modern Next.js 16 frontend with drag-and-drop UI
- Confidence scores and class identification
- Detection results displayed in clean cards
- Mock history page (UI ready, no backend)
- FastAPI backend with CORS enabled
- Model weights: 155MB YOLOv8m trained on 2,521 images

**⏳ What's Partially Built:**
- Supabase SDK installed, `.env` configured
- Empty placeholder files for modular backend (`app/supabase_client.py`, etc.)
- History page UI complete (mock data only)
- About page with full project details

**❌ What's Missing:**
- No bounding box visualization on images
- No persistent detection history (Supabase not connected)
- No real-time camera detection
- No batch processing
- No analytics/insights dashboard
- No user authentication
- No rate limiting or caching
- No deployment infrastructure

---

## 🎯 Feature Priority Matrix

```mermaid
quadrant-chart
    title Feature Value vs. Implementation Effort
    x-axis Low Effort --> High Effort
    y-axis Low Value --> High Value
    quadrant-1 Quick Wins
    quadrant-2 Major Projects
    quadrant-3 Fill-Ins
    quadrant-4 Hard Sells

    Bounding Box Viz: [0.25, 0.85]
    Supabase History: [0.35, 0.90]
    Confidence Sliders: [0.15, 0.65]
    Real-time Camera: [0.70, 0.80]
    Analytics Dashboard: [0.55, 0.75]
    Batch Processing: [0.40, 0.70]
    User Auth: [0.60, 0.65]
    Mobile App: [0.85, 0.85]
    IoT Integration: [0.90, 0.70]
```

---

## 🔴 Phase 1 — Core Infrastructure (Priority: Critical)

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

### 🟠 Phase 2 — Enhanced Frontend & Visualization (Priority: High)

---

#### 2.1 Bounding Box Visualization 📦

**🎯 Goal:** Overlay detected bounding boxes directly on uploaded images with interactive visualization.

**📊 Value Proposition:**
- Users can **see exactly where** waste objects are located
- Improves trust in AI predictions
- Makes detection results more actionable for cleanup efforts
- Enables screenshot sharing with visual proof

**🏗️ Architecture:**

```mermaid
graph TD
    subgraph Frontend["Frontend Layer"]
        IMG["Uploaded Image<br/><img>"]
        CANVAS["HTML5 Canvas Overlay"]
        BBOX_DATA["BBox Coordinates<br/>from API"]
    end
    
    subgraph Backend["Backend Layer"]
        API["/detect endpoint"]
        YOLO["YOLOv8 Model"]
        EXTRACT["Extract bbox coords<br/>x1, y1, x2, y2"]
    end
    
    subgraph UI["User Interactions"]
        HOVER["Hover to highlight"]
        CLICK["Click to focus"]
        ZOOM["Zoom & Pan controls"]
    end
    
    API --> YOLO
    YOLO --> EXTRACT
    EXTRACT -->|"Enhanced JSON"| BBOX_DATA
    BBOX_DATA --> CANVAS
    IMG --> CANVAS
    CANVAS --> HOVER
    CANVAS --> CLICK
    CANVAS --> ZOOM
    
    style Frontend fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style Backend fill:#16213e,stroke:#e94560,color:#e0e0ff
    style UI fill:#0f3460,stroke:#06d6a0,color:#e0e0ff
```

**📝 Implementation Specifications:**

**Backend Changes:**
```python
# backend/main.py - Enhanced detection response
@app.post("/detect")
async def detect_image(file: UploadFile = File(...)):
    # ... existing code ...
    
    results = model(file_path)
    image_height, image_width = results[0].orig_shape
    
    detections = []
    for box in results[0].boxes:
        x1, y1, x2, y2 = box.xyxy[0].tolist()  # Absolute pixel coordinates
        detections.append({
            "class": model.names[int(box.cls)],
            "confidence": float(box.conf),
            "bbox": {
                "x1": int(x1), "y1": int(y1),
                "x2": int(x2), "y2": int(y2),
                "width": int(x2 - x1),
                "height": int(y2 - y1)
            }
        })
    
    return {
        "total_objects": len(detections),
        "detections": detections,
        "image_url": f"/uploads/{file_id}.jpg",
        "image_dimensions": {
            "width": image_width,
            "height": image_height
        }
    }
```

**Frontend Component:**
```typescript
// frontend/src/components/BBoxCanvas.tsx
interface BBoxCanvasProps {
  imageUrl: string;
  imageDimensions: { width: number; height: number };
  detections: Array<{
    class: string;
    confidence: number;
    bbox: { x1: number; y1: number; x2: number; y2: number };
  }>;
}

export function BBoxCanvas({ imageUrl, imageDimensions, detections }: BBoxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  
  // Draw image and bounding boxes on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.src = imageUrl;
    
    img.onload = () => {
      // Scale canvas to fit container while maintaining aspect ratio
      const containerWidth = canvas.parentElement?.clientWidth || 800;
      const scaleFactor = containerWidth / imageDimensions.width;
      
      canvas.width = imageDimensions.width * scaleFactor;
      canvas.height = imageDimensions.height * scaleFactor;
      
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      // Draw bounding boxes
      detections.forEach((det, idx) => {
        const { x1, y1, x2, y2 } = det.bbox;
        const color = CLASS_COLORS[det.class] || '#667eea';
        const isSelected = idx === selectedIndex;
        
        ctx.strokeStyle = color;
        ctx.lineWidth = isSelected ? 4 : 2;
        ctx.strokeRect(
          x1 * scaleFactor, y1 * scaleFactor,
          (x2 - x1) * scaleFactor, (y2 - y1) * scaleFactor
        );
        
        // Draw label background
        const label = `${det.class} ${(det.confidence * 100).toFixed(0)}%`;
        ctx.font = '14px Inter';
        const textWidth = ctx.measureText(label).width;
        ctx.fillStyle = color;
        ctx.fillRect(x1 * scaleFactor, y1 * scaleFactor - 24, textWidth + 12, 22);
        
        // Draw label text
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x1 * scaleFactor + 6, y1 * scaleFactor - 8);
      });
    };
  }, [imageUrl, detections, selectedIndex, scale]);
  
  return (
    <div className={styles.bboxContainer}>
      <canvas ref={canvasRef} onClick={(e) => handleCanvasClick(e)} />
      <div className={styles.controls}>
        <button onClick={() => setScale(s => Math.min(s + 0.2, 3))}>🔍 Zoom In</button>
        <button onClick={() => setScale(s => Math.max(s - 0.2, 0.5))}>🔍 Zoom Out</button>
        <button onClick={() => { setScale(1); setSelectedIndex(null); }}>↺ Reset</button>
      </div>
    </div>
  );
}
```

**✨ Features:**
- ✅ Color-coded boxes per waste class (orange for general_waste, red for plastic_bag, blue for plastic_bottle)
- ✅ Confidence labels overlaid on each box
- ✅ Click-to-highlight specific detection
- ✅ Zoom controls (0.5x to 3x)
- ✅ Pan support for large zoomed images
- ✅ Responsive scaling to fit container
- ✅ Export annotated image as PNG

**📦 Files to Create/Modify:**
- `backend/main.py` — Add bbox coordinates to response
- `frontend/src/components/BBoxCanvas.tsx` — New canvas component
- `frontend/src/components/BBoxCanvas.module.css` — Styling
- `frontend/src/app/page.tsx` — Integrate canvas in results section

**🎯 Success Metrics:**
- Users can see bounding boxes on 100% of detections
- Click-to-highlight works smoothly
- Canvas renders in <500ms after detection

---

#### 2.2 Supabase Detection History Integration 🗄️

**🎯 Goal:** Connect the existing history page to real Supabase database for persistent detection storage.

**📊 Value Proposition:**
- Permanent record of all detections
- Search and filter past detections
- Track waste trends over time
- Enable multi-user support (future)

**🏗️ Database Schema:**

```sql
-- Supabase SQL Schema

-- Main detections table
CREATE TABLE detections (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID,  -- Future: link to auth.users
    image_url TEXT NOT NULL,
    image_path TEXT NOT NULL,
    image_width INTEGER,
    image_height INTEGER,
    total_objects INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB  -- Future: geo-location, device info, etc.
);

-- Individual detection items (one row per detected object)
CREATE TABLE detection_items (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    detection_id UUID REFERENCES detections(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL CHECK (class_name IN ('general_waste', 'plastic_bag', 'plastic_bottle')),
    confidence FLOAT NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    bbox_x1 FLOAT,
    bbox_y1 FLOAT,
    bbox_x2 FLOAT,
    bbox_y2 FLOAT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast querying
CREATE INDEX idx_detections_created_at ON detections(created_at DESC);
CREATE INDEX idx_detections_user ON detections(user_id);
CREATE INDEX idx_detection_items_class ON detection_items(class_name);
CREATE INDEX idx_detection_items_detection_id ON detection_items(detection_id);

-- Analytics view for dashboard
CREATE VIEW detection_analytics AS
SELECT
    DATE(d.created_at) as date,
    COUNT(DISTINCT d.id) as total_scans,
    SUM(d.total_objects) as total_objects,
    AVG(d.total_objects) as avg_objects_per_scan,
    COUNT(CASE WHEN di.class_name = 'general_waste' THEN 1 END) as general_waste_count,
    COUNT(CASE WHEN di.class_name = 'plastic_bag' THEN 1 END) as plastic_bag_count,
    COUNT(CASE WHEN di.class_name = 'plastic_bottle' THEN 1 END) as plastic_bottle_count,
    AVG(di.confidence) as avg_confidence
FROM detections d
LEFT JOIN detection_items di ON d.id = di.detection_id
GROUP BY DATE(d.created_at)
ORDER BY date DESC;
```

**🏗️ Data Flow Architecture:**

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant FastAPI
    participant Supabase
    participant Storage
    
    User->>Frontend: Upload image
    Frontend->>FastAPI: POST /detect
    FastAPI->>FastAPI: Save to local uploads/
    FastAPI->>FastAPI: Run YOLOv8 inference
    FastAPI->>Supabase: INSERT into detections table
    FastAPI->>Supabase: INSERT detection_items (batch)
    Supabase-->>FastAPI: Return detection_id
    FastAPI-->>Frontend: JSON response + detection_id
    Frontend->>Frontend: Display results
    
    Note over User,Frontend: Later: View History
    User->>Frontend: Navigate to /history
    Frontend->>FastAPI: GET /api/detections?page=1&limit=20
    FastAPI->>Supabase: SELECT with pagination
    Supabase-->>FastAPI: Detection records + items
    FastAPI-->>Frontend: Formatted JSON
    Frontend->>Frontend: Render history cards
```

**📝 Backend Implementation:**

```python
# backend/app/supabase_client.py
from supabase import create_client, Client
from dotenv import load_dotenv
import os

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

async def save_detection(image_url: str, image_path: str, 
                        total_objects: int, detections: list,
                        image_width: int, image_height: int) -> str:
    """Save detection to Supabase and return detection_id"""
    
    # Insert main detection record
    detection_data = {
        "image_url": image_url,
        "image_path": image_path,
        "image_width": image_width,
        "image_height": image_height,
        "total_objects": total_objects
    }
    
    result = supabase.table("detections").insert(detection_data).execute()
    detection_id = result.data[0]["id"]
    
    # Insert detection items (batch)
    if detections:
        items = [
            {
                "detection_id": detection_id,
                "class_name": det["class"],
                "confidence": det["confidence"],
                "bbox_x1": det.get("bbox", {}).get("x1"),
                "bbox_y1": det.get("bbox", {}).get("y1"),
                "bbox_x2": det.get("bbox", {}).get("x2"),
                "bbox_y2": det.get("bbox", {}).get("y2")
            }
            for det in detections
        ]
        supabase.table("detection_items").insert(items).execute()
    
    return detection_id

async def get_detection_history(page: int = 1, limit: int = 20, 
                                class_filter: str = None):
    """Get paginated detection history with optional class filter"""
    
    offset = (page - 1) * limit
    
    query = supabase.table("detections") \
        .select("*, detection_items(*)") \
        .order("created_at", desc=True) \
        .range(offset, offset + limit - 1)
    
    if class_filter and class_filter != "all":
        if class_filter == "clean":
            query = query.eq("total_objects", 0)
        else:
            # Filter by class in detection_items
            query = query.filter("detection_items.class_name", "eq", class_filter)
    
    result = query.execute()
    return result.data

async def delete_detection(detection_id: str):
    """Delete detection record (cascade deletes detection_items)"""
    supabase.table("detections").delete().eq("id", detection_id).execute()
```

```python
# backend/main.py - Updated endpoint
from app.supabase_client import save_detection, get_detection_history

@app.post("/detect")
async def detect_image(file: UploadFile = File(...)):
    # ... existing detection code ...
    
    # Save to Supabase
    detection_id = await save_detection(
        image_url=f"/uploads/{file_id}.jpg",
        image_path=file_path,
        total_objects=len(detections),
        detections=detections,
        image_width=image_width,
        image_height=image_height
    )
    
    return {
        "detection_id": detection_id,
        "total_objects": len(detections),
        "detections": detections,
        "image_url": f"/uploads/{file_id}.jpg"
    }

@app.get("/api/detections")
async def list_detections(page: int = 1, limit: int = 20, 
                          filter: str = "all"):
    """Get detection history with pagination and filtering"""
    history = await get_detection_history(page, limit, filter)
    return {"data": history, "page": page, "limit": limit}

@app.delete("/api/detections/{detection_id}")
async def remove_detection(detection_id: str):
    """Delete a detection record"""
    await delete_detection(detection_id)
    return {"status": "deleted", "id": detection_id}
```

**Frontend Integration:**
```typescript
// frontend/src/app/history/page.tsx - Updated
'use client';

import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function HistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  
  useEffect(() => {
    fetchHistory();
  }, [filter, page]);
  
  async function fetchHistory() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/detections?page=${page}&limit=20&filter=${filter}`);
      const data = await res.json();
      setHistory(data.data);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoading(false);
    }
  }
  
  async function deleteDetection(id: string) {
    if (!confirm('Delete this detection?')) return;
    await fetch(`${API_URL}/api/detections/${id}`, { method: 'DELETE' });
    fetchHistory(); // Refresh list
  }
  
  // ... render history cards with real data ...
}
```

**📦 Files to Create/Modify:**
- `backend/app/supabase_client.py` — Database operations
- `backend/main.py` — Add `/api/detections` endpoints
- `frontend/src/app/history/page.tsx` — Replace mock data with API calls
- **Supabase Dashboard** — Create tables using SQL schema above

**🎯 Success Metrics:**
- 100% of detections saved to Supabase
- History page loads in <2s with 20 records
- Filter/pagination works smoothly
- Delete function removes records

---

#### 2.3 Real-Time Camera Detection 📹

**🎯 Goal:** Enable live webcam detection for continuous waste monitoring.

**📊 Value Proposition:**
- Monitor waste bins in real-time
- No need to save/upload images manually
- Perfect for kiosks and public installations
- Enables live demo experiences

**🏗️ Architecture:**

```mermaid
graph TD
    subgraph Browser["Browser"]
        CAM["navigator.mediaDevices<br/>getUserMedia()"]
        VIDEO["<video> element<br/>live stream"]
        CANVAS["Canvas capture<br/>every 2 seconds"]
        BLOB["Image Blob<br/>JPEG 80% quality"]
    end
    
    subgraph Network["Network Layer"]
        FORMDATA["FormData<br/>multipart upload"]
        API["/detect API"]
    end
    
    subgraph Processing["Backend Processing"]
        YOLO["YOLOv8 Inference"]
        RESPONSE["JSON Response"]
    end
    
    subgraph UI["Live UI"]
        OVERLAY["BBox Overlay<br/>on video"]
        DETECTIONS["Detection Feed<br/>scrollable list"]
    end
    
    CAM --> VIDEO
    VIDEO --> CANVAS
    CANVAS -->|"setInterval 2s"| BLOB
    BLOB --> FORMDATA
    FORMDATA --> API
    API --> YOLO
    YOLO --> RESPONSE
    RESPONSE --> OVERLAY
    RESPONSE --> DETECTIONS
    
    style Browser fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style Network fill:#16213e,stroke:#764ba2,color:#e0e0ff
    style Processing fill:#0f3460,stroke:#e94560,color:#e0e0ff
    style UI fill:#0f1a0f,stroke:#06d6a0,color:#e0e0ff
```

**📝 Implementation:**

```typescript
// frontend/src/components/LiveCamera.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './LiveCamera.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function LiveCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [detections, setDetections] = useState<any[]>([]);
  const [fps, setFps] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 1280, height: 720, facingMode: 'environment' } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsStreaming(true);
        startDetectionLoop();
      }
    } catch (err) {
      alert('Camera access denied. Please enable camera permissions.');
    }
  }
  
  function stopCamera() {
    const video = videoRef.current;
    if (video && video.srcObject) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    }
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsStreaming(false);
  }
  
  function startDetectionLoop() {
    let lastTime = Date.now();
    intervalRef.current = setInterval(async () => {
      await captureAndDetect();
      const now = Date.now();
      setFps(Math.round(1000 / (now - lastTime)));
      lastTime = now;
    }, 2000); // Capture every 2 seconds
  }
  
  async function captureAndDetect() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    
    // Draw video frame to canvas
    const ctx = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    
    // Convert canvas to blob
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.8);
    });
    
    // Send to API
    const formData = new FormData();
    formData.append('file', blob, 'frame.jpg');
    
    try {
      const res = await fetch(`${API_URL}/detect`, { method: 'POST', body: formData });
      const data = await res.json();
      
      // Add to detection feed (keep last 20)
      setDetections(prev => [
        { ...data, timestamp: new Date().toISOString() },
        ...prev.slice(0, 19)
      ]);
    } catch (err) {
      console.error('Detection failed:', err);
    }
  }
  
  useEffect(() => {
    return () => stopCamera(); // Cleanup on unmount
  }, []);
  
  return (
    <div className={styles.container}>
      <div className={styles.videoArea}>
        <video ref={videoRef} className={styles.video} playsInline />
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        
        {isStreaming && (
          <div className={styles.statsOverlay}>
            <span className={styles.liveIndicator}>🔴 LIVE</span>
            <span>FPS: {fps}</span>
          </div>
        )}
        
        {!isStreaming && (
          <div className={styles.startOverlay}>
            <button onClick={startCamera} className={styles.startBtn}>
              📹 Start Live Detection
            </button>
          </div>
        )}
        
        {isStreaming && (
          <button onClick={stopCamera} className={styles.stopBtn}>
            ⏹ Stop Camera
          </button>
        )}
      </div>
      
      <div className={styles.detectionFeed}>
        <h3>Detection Feed</h3>
        {detections.map((det, i) => (
          <div key={i} className={styles.feedItem}>
            <span className={styles.feedTime}>
              {new Date(det.timestamp).toLocaleTimeString()}
            </span>
            <span className={styles.feedCount}>
              {det.total_objects} object{det.total_objects !== 1 ? 's' : ''}
            </span>
            <div className={styles.feedClasses}>
              {det.detections.map((d, j) => (
                <span key={j} className={styles.feedClass}>
                  {d.class} {Math.round(d.confidence * 100)}%
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

**📦 Files to Create:**
- `frontend/src/components/LiveCamera.tsx` — Camera component
- `frontend/src/components/LiveCamera.module.css` — Styling
- `frontend/src/app/live/page.tsx` — New live detection page
- Add navigation link in `Navbar.tsx`

**🎯 Success Metrics:**
- Camera initializes in <2s
- Stable 0.5 FPS detection rate (every 2 seconds)
- Detection feed updates in real-time
- No memory leaks after 10+ minutes running

---

#### 2.4 Interactive Confidence Threshold Slider 🎚️

**🎯 Goal:** Let users adjust confidence threshold in real-time to filter low-confidence detections.

**📊 Value Proposition:**
- Users can tune precision vs. recall trade-off
- Reduces false positives for critical applications
- Educational: shows how confidence affects results

**Implementation:**
```typescript
// frontend/src/app/page.tsx - Add slider
const [minConfidence, setMinConfidence] = useState(0.25);

// Filter detections based on threshold
const filteredDetections = result?.detections.filter(
  d => d.confidence >= minConfidence
) || [];

// UI Component
<div className={styles.confidenceControl}>
  <label>Min Confidence: {(minConfidence * 100).toFixed(0)}%</label>
  <input 
    type="range" 
    min="0" 
    max="1" 
    step="0.05"
    value={minConfidence}
    onChange={(e) => setMinConfidence(parseFloat(e.target.value))}
  />
  <span className={styles.filtered}>
    Showing {filteredDetections.length} of {result?.detections.length}
  </span>
</div>
```

**Backend Enhancement (Optional):**
```python
# Allow threshold as query param
@app.post("/detect")
async def detect_image(file: UploadFile = File(...), 
                       min_conf: float = 0.25):
    results = model(file_path, conf=min_conf)  # YOLOv8 built-in filtering
    # ...
```

---

### 🟡 Phase 3 — Advanced Features & Analytics (Priority: Medium)

---

### 🟡 Phase 3 — Advanced Features & Analytics (Priority: Medium)

---

#### 3.1 Analytics Dashboard 📊

**🎯 Goal:** Visualize detection trends, waste composition, and usage statistics.

**📊 Value Proposition:**
- Identify waste accumulation patterns
- Track cleanup effectiveness over time
- Data-driven decision making for waste management
- Export reports for stakeholders

**🏗️ Dashboard Architecture:**

```mermaid
graph TD
    subgraph Data["Data Sources"]
        SUPABASE["Supabase<br/>detection_analytics view"]
        REALTIME["Real-time aggregations<br/>Last 24h cache"]
    end
    
    subgraph Backend["Backend API"]
        STATS["/api/analytics/stats<br/>Overall metrics"]
        TRENDS["/api/analytics/trends<br/>Time-series data"]
        COMPOSITION["/api/analytics/composition<br/>Class breakdown"]
    end
    
    subgraph Frontend["Dashboard UI"]
        CARDS["Stat Cards<br/>Total scans, objects, avg"]
        PIE["Pie Chart<br/>Waste composition"]
        LINE["Line Chart<br/>Detection volume over time"]
        BAR["Bar Chart<br/>Detections by class"]
        HEATMAP["Calendar Heatmap<br/>Daily activity"]
    end
    
    SUPABASE --> STATS
    SUPABASE --> TRENDS
    SUPABASE --> COMPOSITION
    REALTIME --> STATS
    
    STATS --> CARDS
    COMPOSITION --> PIE
    TRENDS --> LINE
    COMPOSITION --> BAR
    TRENDS --> HEATMAP
    
    style Data fill:#1a1a2e,stroke:#667eea,color:#e0e0ff
    style Backend fill:#16213e,stroke:#764ba2,color:#e0e0ff
    style Frontend fill:#0f3460,stroke:#06d6a0,color:#e0e0ff
```

**📝 Backend Analytics API:**

```python
# backend/app/analytics.py
from datetime import datetime, timedelta
from typing import Optional

async def get_overall_stats(days: int = 30):
    """Get overall statistics for the last N days"""
    cutoff = datetime.now() - timedelta(days=days)
    
    query = supabase.table("detections") \
        .select("*, detection_items(*)") \
        .gte("created_at", cutoff.isoformat())
    
    data = query.execute().data
    
    total_scans = len(data)
    total_objects = sum(d["total_objects"] for d in data)
    avg_objects = total_objects / total_scans if total_scans > 0 else 0
    
    # Class breakdown
    all_items = [item for d in data for item in d["detection_items"]]
    class_counts = {}
    for item in all_items:
        cls = item["class_name"]
        class_counts[cls] = class_counts.get(cls, 0) + 1
    
    return {
        "period_days": days,
        "total_scans": total_scans,
        "total_objects": total_objects,
        "avg_objects_per_scan": round(avg_objects, 2),
        "class_breakdown": class_counts,
        "most_common_class": max(class_counts, key=class_counts.get) if class_counts else None
    }

async def get_time_series(days: int = 30, granularity: str = "day"):
    """Get detection trends over time"""
    cutoff = datetime.now() - timedelta(days=days)
    
    # Use the analytics view for pre-aggregated data
    query = supabase.table("detection_analytics") \
        .select("*") \
        .gte("date", cutoff.date().isoformat()) \
        .order("date", desc=False)
    
    data = query.execute().data
    
    return {
        "granularity": granularity,
        "data_points": [
            {
                "date": row["date"],
                "scans": row["total_scans"],
                "objects": row["total_objects"],
                "avg_objects": row["avg_objects_per_scan"],
                "general_waste": row["general_waste_count"],
                "plastic_bag": row["plastic_bag_count"],
                "plastic_bottle": row["plastic_bottle_count"]
            }
            for row in data
        ]
    }

# backend/main.py - Add analytics endpoints
@app.get("/api/analytics/stats")
async def analytics_stats(days: int = 30):
    return await get_overall_stats(days)

@app.get("/api/analytics/trends")
async def analytics_trends(days: int = 30):
    return await get_time_series(days)

@app.get("/api/analytics/export")
async def export_analytics(days: int = 30, format: str = "csv"):
    """Export analytics data as CSV or JSON"""
    data = await get_time_series(days)
    
    if format == "csv":
        # Convert to CSV format
        import csv
        from io import StringIO
        output = StringIO()
        writer = csv.DictWriter(output, fieldnames=data["data_points"][0].keys())
        writer.writeheader()
        writer.writerows(data["data_points"])
        return Response(content=output.getvalue(), media_type="text/csv")
    
    return data
```

**Dashboard UI Components:**

```typescript
// frontend/src/app/analytics/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { LineChart, Line, PieChart, Pie, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import styles from './page.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function AnalyticsPage() {
  const [stats, setStats] = useState(null);
  const [trends, setTrends] = useState(null);
  const [period, setPeriod] = useState(30);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchAnalytics();
  }, [period]);
  
  async function fetchAnalytics() {
    setLoading(true);
    try {
      const [statsRes, trendsRes] = await Promise.all([
        fetch(`${API_URL}/api/analytics/stats?days=${period}`),
        fetch(`${API_URL}/api/analytics/trends?days=${period}`)
      ]);
      
      setStats(await statsRes.json());
      setTrends(await trendsRes.json());
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setLoading(false);
    }
  }
  
  if (loading) return <div className={styles.loading}>Loading analytics...</div>;
  
  // Prepare pie chart data
  const pieData = stats?.class_breakdown ? 
    Object.entries(stats.class_breakdown).map(([name, value]) => ({
      name: name.replace('_', ' ').toUpperCase(),
      value
    })) : [];
  
  return (
    <div className={styles.page}>
      <section className={styles.header}>
        <h1>Analytics <span className={styles.accent}>Dashboard</span></h1>
        <div className={styles.periodSelector}>
          {[7, 30, 90, 365].map(days => (
            <button 
              key={days}
              className={period === days ? styles.active : ''}
              onClick={() => setPeriod(days)}
            >
              {days}d
            </button>
          ))}
        </div>
      </section>
      
      {/* Summary Cards */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statIcon}>📊</div>
          <div className={styles.statValue}>{stats?.total_scans || 0}</div>
          <div className={styles.statLabel}>Total Scans</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon}>🎯</div>
          <div className={styles.statValue}>{stats?.total_objects || 0}</div>
          <div className={styles.statLabel}>Objects Detected</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon}>📈</div>
          <div className={styles.statValue}>{stats?.avg_objects_per_scan || 0}</div>
          <div className={styles.statLabel}>Avg per Scan</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statIcon}>🏆</div>
          <div className={styles.statValue}>{stats?.most_common_class || 'N/A'}</div>
          <div className={styles.statLabel}>Most Common</div>
        </div>
      </div>
      
      {/* Waste Composition Pie Chart */}
      <div className={styles.chartCard}>
        <h2>Waste Composition</h2>
        <PieChart width={500} height={300}>
          <Pie
            data={pieData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={100}
            fill="#667eea"
            label
          />
          <Tooltip />
          <Legend />
        </PieChart>
      </div>
      
      {/* Detection Trends Line Chart */}
      <div className={styles.chartCard}>
        <h2>Detection Trends</h2>
        <LineChart width={800} height={300} data={trends?.data_points || []}>
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="scans" stroke="#667eea" name="Scans" />
          <Line type="monotone" dataKey="objects" stroke="#e94560" name="Objects" />
        </LineChart>
      </div>
      
      {/* Class Distribution Bar Chart */}
      <div className={styles.chartCard}>
        <h2>Detections by Class</h2>
        <BarChart width={600} height={300} data={trends?.data_points || []}>
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey="general_waste" fill="#f59e0b" name="General Waste" />
          <Bar dataKey="plastic_bag" fill="#ef4444" name="Plastic Bag" />
          <Bar dataKey="plastic_bottle" fill="#3b82f6" name="Plastic Bottle" />
        </BarChart>
      </div>
      
      {/* Export Button */}
      <div className={styles.exportSection}>
        <button 
          onClick={() => window.open(`${API_URL}/api/analytics/export?days=${period}&format=csv`)}
          className={styles.exportBtn}
        >
          📥 Export as CSV
        </button>
      </div>
    </div>
  );
}
```

**📦 Dependencies to Add:**
```bash
cd frontend
npm install recharts  # Charting library
```

**📦 Files to Create/Modify:**
- `backend/app/analytics.py` — Analytics functions
- `backend/main.py` — Add analytics endpoints
- `frontend/src/app/analytics/page.tsx` — Dashboard page
- `frontend/src/app/analytics/page.module.css` — Dashboard styling
- `frontend/package.json` — Add recharts dependency

**🎯 Success Metrics:**
- Dashboard loads in <3s
- Charts render smoothly
- CSV export downloads correct data
- Real-time stats update on new detections

---

#### 3.2 Batch Image Processing 📦

**🎯 Goal:** Upload multiple images at once for bulk waste detection.

**📊 Value Proposition:**
- Process entire folders of images
- Efficient for large-scale audits
- Time-saving for batch analysis

**🏗️ Architecture:**

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant FastAPI
    participant YOLO
    participant Supabase
    
    User->>Frontend: Select 10 images
    Frontend->>Frontend: Create FormData with all files
    Frontend->>FastAPI: POST /detect/batch
    
    loop For each image
        FastAPI->>FastAPI: Save image
        FastAPI->>YOLO: Run inference
        YOLO-->>FastAPI: Detection results
        FastAPI->>Supabase: Save detection
    end
    
    FastAPI-->>Frontend: Array of detection results
    Frontend->>Frontend: Display batch results
```

**📝 Implementation:**

```python
# backend/main.py
@app.post("/detect/batch")
async def detect_batch(files: List[UploadFile] = File(...)):
    """Process multiple images in a batch"""
    
    if len(files) > 20:
        raise HTTPException(400, "Maximum 20 images per batch")
    
    results = []
    
    for file in files:
        # Process each image (reuse existing detection logic)
        file_id = str(uuid.uuid4())
        file_path = f"{UPLOAD_FOLDER}/{file_id}.jpg"
        
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # Run detection
        detection_results = model(file_path)
        image_height, image_width = detection_results[0].orig_shape
        
        detections = []
        for box in detection_results[0].boxes:
            detections.append({
                "class": model.names[int(box.cls)],
                "confidence": float(box.conf)
            })
        
        # Save to Supabase
        detection_id = await save_detection(
            image_url=f"/uploads/{file_id}.jpg",
            image_path=file_path,
            total_objects=len(detections),
            detections=detections,
            image_width=image_width,
            image_height=image_height
        )
        
        results.append({
            "file_name": file.filename,
            "detection_id": detection_id,
            "total_objects": len(detections),
            "detections": detections,
            "image_url": f"/uploads/{file_id}.jpg"
        })
    
    return {
        "batch_size": len(files),
        "results": results,
        "summary": {
            "total_images": len(files),
            "total_objects": sum(r["total_objects"] for r in results),
            "avg_objects_per_image": sum(r["total_objects"] for r in results) / len(files)
        }
    }
```

```typescript
// frontend/src/app/batch/page.tsx
'use client';

import { useState, useRef } from 'react';
import styles from './page.module.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export default function BatchPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  
  function handleFiles(selectedFiles: FileList) {
    const fileArray = Array.from(selectedFiles).slice(0, 20);
    setFiles(fileArray);
  }
  
  async function processBatch() {
    if (files.length === 0) return;
    
    setLoading(true);
    setProgress(0);
    
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    
    try {
      const res = await fetch(`${API_URL}/detect/batch`, {
        method: 'POST',
        body: formData
      });
      
      if (!res.ok) throw new Error('Batch processing failed');
      
      const data = await res.json();
      setResults(data);
    } catch (err) {
      alert('Batch processing failed: ' + err.message);
    } finally {
      setLoading(false);
      setProgress(100);
    }
  }
  
  return (
    <div className={styles.page}>
      <h1>Batch <span className={styles.accent}>Processing</span></h1>
      <p className={styles.subtitle}>Upload up to 20 images for bulk waste detection</p>
      
      {/* File Upload */}
      <div className={styles.uploadSection}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
          style={{ display: 'none' }}
        />
        <button onClick={() => fileRef.current?.click()} className={styles.selectBtn}>
          📁 Select Images ({files.length}/20)
        </button>
        {files.length > 0 && (
          <button onClick={processBatch} className={styles.processBtn} disabled={loading}>
            {loading ? '⏳ Processing...' : '🚀 Process Batch'}
          </button>
        )}
      </div>
      
      {/* File List */}
      {files.length > 0 && (
        <div className={styles.fileList}>
          {files.map((file, i) => (
            <div key={i} className={styles.fileItem}>
              <span>{file.name}</span>
              <span className={styles.fileSize}>
                {(file.size / 1024).toFixed(1)} KB
              </span>
            </div>
          ))}
        </div>
      )}
      
      {/* Progress Bar */}
      {loading && (
        <div className={styles.progressBar}>
          <div className={styles.progressFill} style={{ width: `${progress}%` }} />
        </div>
      )}
      
      {/* Results */}
      {results && (
        <div className={styles.results}>
          <div className={styles.summary}>
            <div className={styles.summaryCard}>
              <div className={styles.summaryValue}>{results.summary.total_images}</div>
              <div className={styles.summaryLabel}>Images Processed</div>
            </div>
            <div className={styles.summaryCard}>
              <div className={styles.summaryValue}>{results.summary.total_objects}</div>
              <div className={styles.summaryLabel}>Total Objects</div>
            </div>
            <div className={styles.summaryCard}>
              <div className={styles.summaryValue}>{results.summary.avg_objects_per_image.toFixed(1)}</div>
              <div className={styles.summaryLabel}>Avg per Image</div>
            </div>
          </div>
          
          <div className={styles.detailList}>
            {results.results.map((result, i) => (
              <div key={i} className={styles.resultCard}>
                <img src={`${API_URL}${result.image_url}`} alt={result.file_name} />
                <div className={styles.resultInfo}>
                  <div className={styles.resultFile}>{result.file_name}</div>
                  <div className={styles.resultCount}>
                    {result.total_objects} object{result.total_objects !== 1 ? 's' : ''}
                  </div>
                  <div className={styles.resultClasses}>
                    {result.detections.map((d, j) => (
                      <span key={j} className={styles.resultClass}>
                        {d.class} {Math.round(d.confidence * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

**📦 Files to Create:**
- `backend/main.py` — Add `/detect/batch` endpoint
- `frontend/src/app/batch/page.tsx` — Batch processing page
- `frontend/src/app/batch/page.module.css` — Styling

**🎯 Success Metrics:**
- Process 10 images in <30s
- UI shows progress accurately
- All detections saved to Supabase

---

#### 3.3 User Authentication & Profiles 🔐

**🎯 Goal:** Add user accounts with Supabase Auth for multi-user support.

**📊 Value Proposition:**
- Personal detection history per user
- Secure API access
- User preferences and settings
- Role-based permissions (admin, user, viewer)

**🏗️ Auth Flow:**

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Supabase Auth
    participant FastAPI
    participant Database
    
    User->>Frontend: Sign up / Log in
    Frontend->>Supabase Auth: Create session
    Supabase Auth-->>Frontend: JWT token
    Frontend->>Frontend: Store token in localStorage
    
    Note over User,Frontend: Making API requests
    Frontend->>FastAPI: POST /detect (+ JWT in header)
    FastAPI->>Supabase Auth: Verify JWT
    Supabase Auth-->>FastAPI: User ID
    FastAPI->>Database: Save detection with user_id
    Database-->>FastAPI: Success
    FastAPI-->>Frontend: Detection result
```

**Implementation:** (See Phase 4.5 for detailed auth implementation)

---

#### 3.4 Advanced Search & Filters 🔍

**🎯 Goal:** Search detection history by date, class, confidence, location (future).

**Features:**
- Full-text search on image filenames
- Date range picker (from/to)
- Multi-class filter (e.g., show only plastic_bottle + plastic_bag)
- Confidence range slider (e.g., 70-100%)
- Sort by: date, confidence, object count

**Implementation:**
```typescript
// frontend/src/app/history/page.tsx - Enhanced filters
const [search, setSearch] = useState('');
const [dateRange, setDateRange] = useState({ from: null, to: null });
const [classFilters, setClassFilters] = useState<Set<string>>(new Set());
const [confRange, setConfRange] = useState([0, 1]);

// Build query params
const queryParams = new URLSearchParams({
  search,
  date_from: dateRange.from?.toISOString() || '',
  date_to: dateRange.to?.toISOString() || '',
  classes: Array.from(classFilters).join(','),
  conf_min: confRange[0].toString(),
  conf_max: confRange[1].toString()
});

// Fetch with filters
fetch(`${API_URL}/api/detections?${queryParams}`);
```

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

---

## 📝 Implementation Strategy & Prioritization

### Recommended Implementation Order

Based on value delivery, technical dependencies, and complexity, here's the suggested order:

**🚀 Quick Wins (Week 1-2):**
1. ✅ **Bounding Box Visualization** — High value, moderate effort
   - Start with bbox-api → bbox-canvas
   - Immediate visual improvement to user experience
   - No external dependencies

2. ✅ **Confidence Threshold Slider** — High value, low effort
   - Single component change
   - Enhances user control
   - Can be done in parallel with bbox work

**🏗️ Foundation (Week 3-4):**
3. ✅ **Supabase Integration** — Critical for all future features
   - supabase-schema → supabase-client → history-api → history-integration
   - Unlocks persistent storage
   - Required for analytics and auth

**📊 Value Additions (Week 5-6):**
4. ✅ **Analytics Dashboard** — High value, builds on Supabase
   - analytics-backend → analytics-dashboard
   - Provides business insights
   - Depends on having real detection data

5. ✅ **Batch Processing** — Medium-high value, standalone feature
   - batch-api → batch-ui
   - Useful for power users
   - Can be done in parallel with analytics

**🎥 Interactive Features (Week 7-8):**
6. ✅ **Live Camera Detection** — High value, complex feature
   - live-camera-ui → live-camera-page
   - Requires testing across devices
   - Best done after core features are stable

**🔐 Production Readiness (Week 9-10+):**
7. ✅ **User Authentication** — Essential for production
   - user-auth-setup → auth-ui
   - Enables multi-user support
   - Should be added before public launch

---

### Feature Comparison Matrix

| Feature | Value | Effort | Dependencies | Priority | Est. Time |
|:---|:---:|:---:|:---|:---:|:---:|
| **Bounding Box Viz** | 🟢🟢🟢🟢 | 🟡🟡 | None | P0 | 8-12h |
| **Confidence Slider** | 🟢🟢🟢 | 🟢 | None | P0 | 2-4h |
| **Supabase History** | 🟢🟢🟢🟢🟢 | 🟡🟡🟡 | Supabase account | P0 | 16-20h |
| **Analytics Dashboard** | 🟢🟢🟢🟢 | 🟡🟡🟡 | Supabase data | P1 | 12-16h |
| **Batch Processing** | 🟢🟢🟢 | 🟡🟡 | None | P1 | 8-10h |
| **Live Camera** | 🟢🟢🟢🟢 | 🔴🔴🔴 | Camera permissions | P1 | 16-24h |
| **User Auth** | 🟢🟢🟢 | 🟡🟡🟡 | Supabase Auth | P2 | 12-16h |
| **Advanced Search** | 🟢🟢 | 🟡🟡 | Supabase data | P2 | 6-8h |

**Legend:**
- 🟢 Low | 🟡 Medium | 🔴 High
- P0 = Critical | P1 = High | P2 = Medium

---

### Development Guidelines & Best Practices

#### Backend Standards
```python
# Use async/await consistently
@app.post("/detect")
async def detect_image(file: UploadFile = File(...)):
    result = await run_detection(file)  # Don't block event loop
    return result

# Add proper error handling
try:
    detection_id = await save_detection(...)
except Exception as e:
    logger.error(f"Supabase save failed: {e}")
    # Fallback to local storage or retry
    
# Use Pydantic models for validation
from pydantic import BaseModel, validator

class DetectionResponse(BaseModel):
    detection_id: str
    total_objects: int
    detections: List[DetectionItem]
```

#### Frontend Standards
```typescript
// Use TypeScript strictly
interface DetectionResult {
  detection_id: string;
  total_objects: number;
  detections: Detection[];
}

// Extract reusable logic to hooks
function useDetection() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DetectionResult | null>(null);
  
  async function detect(file: File) {
    setLoading(true);
    try {
      const res = await fetch('/detect', { ... });
      setResult(await res.json());
    } finally {
      setLoading(false);
    }
  }
  
  return { detect, loading, result };
}
```

---

### ✅ Definition of Done Checklist

Before marking any feature as "done," ensure:

- [ ] Code passes linting (ruff for Python, ESLint for TypeScript)
- [ ] No console errors in browser
- [ ] Works on Chrome, Firefox, Safari
- [ ] Responsive on mobile (375px+) and desktop (1920px)
- [ ] Loading states implemented
- [ ] Error handling with user-friendly messages
- [ ] Accessibility: keyboard navigation works, ARIA labels present
- [ ] Documentation updated (README, API docs)
- [ ] Committed to git with descriptive message
- [ ] Tested with real user flow (not just unit tests)

---
