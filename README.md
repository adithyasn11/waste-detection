# 🗑️ Waste Detection System

A FastAPI-based waste detection system using YOLOv8 with Supabase integration.

## 📋 Project Overview

This project detects waste types in images using a trained YOLOv8 model:

- **Classes**: General Waste, Plastic Bag, Plastic Bottle
- **Backend**: FastAPI with Supabase integration
- **ML Model**: Custom trained YOLOv8 model
- **Dataset**: Roboflow water waste detection dataset

---

## 🚀 Quick Start Setup (for your friend)

### Prerequisites

- **Python 3.8+** (Tested on Python 3.10)
- **Git**
- **pip** (Python package manager)

### Step 1: Clone the Repository

```bash
git clone <your-github-repo-url>
cd waste-management
```

### Step 2: Create Python Virtual Environment

**On Windows (PowerShell):**

```powershell
python -m venv backend\venv
backend\venv\Scripts\Activate.ps1
```

**On Windows (CMD):**

```cmd
python -m venv backend\venv
backend\venv\Scripts\activate.bat
```

**On macOS/Linux:**

```bash
python3 -m venv backend/venv
source backend/venv/bin/activate
```

### Step 3: Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### Step 4: Configure Environment Variables

**Create `.env` file in the `backend/` directory:**

```bash
cp .env.example .env
```

Then edit `.env` and add your Supabase credentials:

```dotenv
SUPABASE_URL=https://your-supabase-url.supabase.co
SUPABASE_KEY=your_supabase_publishable_key
```

**To get Supabase credentials:**

1. Go to [app.supabase.com](https://app.supabase.com)
2. Create a new project or use existing one
3. Go to **Settings → API**
4. Copy the **Project URL** and **Publishable Key** (anon)

### Step 5: Download Pre-trained Model Weights

The model weights are NOT included in git (saved in `.gitignore` to reduce repo size).

**Option A: Use existing trained model**

```bash
# The weights should be at: backend/../runs/detect/waste_v2/weights/best.pt
# Ask you for the weights file or download from your training directory
```

**Option B: Train a new model (Advanced)**

```bash
# From the backend directory:
python -c "from ultralytics import YOLO; YOLO('yolov8m.yaml').train(data='../dataset/data.yaml', epochs=100, img=640)"
```

### Step 6: Run the API Server

```bash
# Make sure you're in the backend/ directory and venv is activated
python main.py
```

Expected output:

```
INFO:     Uvicorn running on http://127.0.0.1:8000
INFO:     Application startup complete
```

### Step 7: Test the API

**Health Check:**

```bash
curl http://localhost:8000/
```

**Upload Image for Detection:**

```bash
curl -X POST "http://localhost:8000/detect" -F "file=@image.jpg"
```

Response example:

```json
{
  "total_objects": 2,
  "detections": [
    { "class": "plastic_bottle", "confidence": 0.95 },
    { "class": "plastic_bag", "confidence": 0.87 }
  ]
}
```

---

## 📁 Project Structure

```
waste-management/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app routes
│   │   ├── supabase_client.py    # Supabase integration
│   │   └── yolo_service.py       # YOLO model service
│   ├── model/
│   │   └── best.pt          # Trained model weights
│   ├── uploads/             # Uploaded images storage
│   ├── venv/                # Virtual environment (don't commit)
│   ├── main.py              # Entry point
│   ├── requirements.txt      # Python dependencies
│   └── .env.example          # Environment template
├── dataset/
│   ├── train/images         # Training images
│   ├── valid/images         # Validation images
│   ├── test/images          # Test images
│   └── data.yaml            # Dataset configuration
├── runs/
│   ├── detect/
│   │   └── waste_v2/
│   │       └── weights/
│   │           ├── best.pt      # Best epoch weights
│   │           └── last.pt      # Last epoch weights
├── frontend/                # Frontend code (if applicable)
├── yolov8m.pt              # Base YOLOv8 model
├── .env                    # Environment variables (don't commit)
├── .gitignore              # Git ignore rules
└── README.md               # This file
```

---

## ⚙️ Troubleshooting

### Issue: `ModuleNotFoundError: No module named 'fastapi'`

**Solution:** Make sure virtual environment is activated and dependencies are installed:

```bash
# Activate venv first
# Then reinstall
pip install -r requirements.txt
```

### Issue: `CUDA out of memory` (GPU error)

**Solution:** Use CPU mode by modifying the model loading:

```python
# In backend/main.py, change:
model = YOLO("../runs/detect/waste_v2/weights/best.pt").to('cpu')
```

### Issue: Model file not found

**Solution:** Download/transfer the weights file:

```bash
# Ask for best.pt from original developer
# Place in: backend/../runs/detect/waste_v2/weights/best.pt
```

### Issue: Supabase connection fails

**Solution:** Verify credentials in `.env`:

```bash
# Check if SUPABASE_URL and SUPABASE_KEY are correct
# Don't commit .env file with real credentials
```

---

## 🔐 Security Notes

- ✅ `.env` file is in `.gitignore` (never committed)
- ✅ Use `.env.example` as template
- ✅ Never share your API keys
- ✅ Rotate credentials if they're exposed

---

## 📦 Key Dependencies

| Package                | Purpose               |
| ---------------------- | --------------------- |
| `fastapi`              | Web framework         |
| `ultralytics`          | YOLOv8 model          |
| `python-dotenv`        | Environment variables |
| `supabase`             | Database backend      |
| `opencv-python`        | Image processing      |
| `torch`, `torchvision` | Deep learning         |
| `uvicorn`              | ASGI server           |

---

## 🧠 Model Information

- **Architecture**: YOLOv8 Medium
- **Training Dataset**: Roboflow (water-waste-detection-bfvku)
- **Classes**: 3 (general_waste, plastic_bag, plastic_bottle)
- **Input Size**: 640x640

---

## 💡 Next Steps

- [ ] Add database integration with Supabase
- [ ] Create frontend UI
- [ ] Add batch processing API
- [ ] Implement result caching
- [ ] Add logging and monitoring
- [ ] Deploy to production

---

## 📞 Support

If your friend encounters issues:

1. Check **Troubleshooting** section above
2. Verify all dependencies are installed: `pip list`
3. Ensure virtual environment is activated
4. Check detailed error messages in terminal output
5. Ask for the missing model weights file if needed

---

## ✅ Checklist for New Developer

- [ ] Clone repository
- [ ] Create virtual environment
- [ ] Install dependencies
- [ ] Create `.env` from `.env.example`
- [ ] Add Supabase credentials
- [ ] Obtain/download model weights
- [ ] Run `python main.py`
- [ ] Test with `curl` or Postman
- [ ] Ready to develop! 🚀

---

**Last Updated:** February 2026
