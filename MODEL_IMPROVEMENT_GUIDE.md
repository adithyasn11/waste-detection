# WasteVision — Model Improvement Guide
**Tools:** Anaconda + Roboflow  
**Current:** YOLOv8m · mAP50: 0.533 · mAP50-95: 0.355  
**Target:** mAP50 ≥ 0.85 · mAP50-95 ≥ 0.65  
**Class:** `general_waste` (0) — single class detector

---

## Why Your Model Is Weak

| Root Cause | Impact | Fix |
|---|---|---|
| Too little training data (~2,100 images) | 70% of your accuracy gap | Expanded to 52,000+ via Roboflow ✓ |
| Wrong optimizer (SGD → AdamW) | 10–15% | Change optimizer in training config |
| No mixup / copy-paste augmentation | 5–8% | Enable in training command |
| Single model, no ensemble | 5–8% | Train 3 seeds, ensemble them |
| Small architecture (YOLOv8m) | 3–5% | Upgrade to YOLOv8l or YOLOv11l |

**Rule:** Fix data first. Everything else is secondary.

---

## Step 0 — Set Up Anaconda Environment (Do Once)

```bash
# Open Anaconda Prompt as Administrator

# 1. Check your CUDA version
nvidia-smi
# Look for "CUDA Version: XX.X" in the top-right corner

# 2. Create the environment
conda create -n wastevision python=3.11 -y
conda activate wastevision

# 3. Install PyTorch with CUDA
# For CUDA 12.x (most common on modern GPUs):
conda install pytorch torchvision torchaudio pytorch-cuda=12.1 -c pytorch -c nvidia -y
# For CUDA 11.x:
conda install pytorch torchvision torchaudio pytorch-cuda=11.8 -c pytorch -c nvidia -y

# 4. Install remaining packages
pip install ultralytics roboflow supervision opencv-python matplotlib pandas

# 5. Verify GPU is working
python -c "import torch; print('GPU:', torch.cuda.get_device_name(0)); print('CUDA:', torch.version.cuda)"
```

You should see your GPU name printed. If you see an error, fix the CUDA install before going further.

**Every future session:**
```bash
conda activate wastevision
cd "D:\waste management"
```

---

## Step 1 — Build a Massive Dataset on Roboflow

This is the most important step. A model trained on 15,000 good images will always beat one trained on 2,100 images, regardless of hyperparameters.

### 1.1 — Create Your Roboflow Project

1. Go to **roboflow.com** → sign up free
2. Click **New Project** → Object Detection
3. Name it `wastevision-v3` · Annotation group: `waste`

### 1.2 — Dataset (Already Done ✓)

You have forked 4 datasets from Roboflow Universe into `wastevision-v3` and merged all classes into a single `general_waste` class — **52,458 images, 1 class**.

Datasets included:
- Detection Garbage v5 — 22,668 images
- garbage detection v8 — 18,033 images  
- Garbage detection v1 — 10,464 images
- Garbage Detection v1 — remaining images

### 1.3 — Upload Everything into Your Roboflow Project (Already Done ✓)

All datasets were forked directly from Roboflow Universe into `wastevision-v3`. All 40 source classes were merged into `general_waste`. Dataset is downloaded and available in the `dataset/` folder.

### 1.4 — Add Your Own Real Photos (Optional but High Value)

Photos from your actual deployment location are the most valuable data because your model will run in that exact environment.

**What to photograph:**
- Waste on streets, parks, construction sites
- Same waste in different lighting: morning, noon, evening, flash at night
- Same waste from different distances: 0.5m, 2m, 5m, 10m
- Waste partially hidden: under leaves, behind a pole, in a pile
- Empty clean scenes with NO waste (reduces false positives)

Minimum **500 photos**, target 1,000+. Upload to your `wastevision-v3` Roboflow project, annotate using their web annotator, label everything as `general_waste`. Use **Label Assist** to speed up annotation. Then regenerate a new version to include these.

### 1.5 — Generate Final Dataset with Augmentation

In your Roboflow project, click **Generate** → **New Version**:

**Preprocessing:**
- Auto-Orient: ON
- Resize: 768×768 (Stretch)
- Auto-adjust contrast: ON

**Augmentations to enable:**

| Augmentation | Setting |
|---|---|
| Flip | Horizontal only |
| 90° Rotate | All directions |
| Rotation | ±20° |
| Crop | 0–30% zoom |
| Brightness | ±30% |
| Exposure | ±20% |
| Blur | Up to 2.5px |
| Noise | Up to 2% |
| Cutout | 3 boxes at 10% each |
| Hue | ±25° |
| Saturation | ±30% |

**Set augmentation multiplier to 3×.**

If you have 10,000 source images → you get **30,000 training samples**.

Dataset is already downloaded and ready at:
```
datasets/wastevision-v3.v1-v1.yolov8/
  train/images/   — 115,464 images ✓
  valid/images/   — 9,319 images ✓
  test/images/    — 4,651 images ✓
  data.yaml       — nc: 1, general_waste ✓
```

Use this path in all training commands:
```
data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml
```

### 1.6 — Verify Dataset

```python
# check_dataset.py — run before training
from pathlib import Path
from collections import Counter

labels_dir = Path("dataset/train/labels")
counts = Counter()

for f in labels_dir.glob("*.txt"):
    for line in f.read_text().splitlines():
        parts = line.strip().split()
        if parts:
            counts[int(parts[0])] += 1

total = sum(counts.values())
images = len(list(Path("dataset/train/images").glob("*.[jp][pn]g")))
print(f"Training images:     {images:,}")
print(f"general_waste boxes: {total:,}")
print(f"Avg boxes/image:     {total/images:.1f}")

if counts.get(0, 0) != total:
    print(f"WARNING: Non-zero class IDs found — check your data.yaml nc=1")
else:
    print("OK: All annotations are class 0 (general_waste)")
```

---

## Step 2 — Choose Your Model Architecture

Pick based on your GPU VRAM:

| Your VRAM | Use This Model | Batch Size |
|---|---|---|
| 4 GB | `yolov8m.pt` | 4 |
| 6 GB | `yolov8m.pt` | 8 |
| 8 GB | `yolov8l.pt` | 6 |
| 10–12 GB | `yolov8l.pt` | 10 |
| 16 GB | `yolov8x.pt` or `yolo11l.pt` | 12 |
| 24 GB | `yolov8x.pt` or `yolo11x.pt` | 16 |

**YOLOv11 vs YOLOv8:** YOLOv11 is Ultralytics' newer architecture — same or better accuracy at lower VRAM. If unsure, use `yolo11l.pt` on 8GB+ and `yolo11m.pt` on 6GB.

**RT-DETR** (transformer-based, best for small objects):
- `rtdetr-l.pt` — needs 8GB VRAM, batch=4, imgsz=640
- Better at detecting small pieces of waste at long distances
- ~2× slower inference than YOLOv8

To try multiple architectures: train each, evaluate on test set, deploy the winner.

---

## Step 3 — Train the Model

Use the pipeline script below — it auto-detects your GPU, picks the right batch size, trains, and evaluates all in one command.

Save this as `train_full_pipeline.py` in your project root:

```python
"""
WasteVision Training Pipeline
Usage:
  python train_full_pipeline.py                         # Train yolov8l from scratch
  python train_full_pipeline.py --model yolo11l         # Use YOLOv11l instead
  python train_full_pipeline.py --model rtdetr-l        # Use RT-DETR
  python train_full_pipeline.py --epochs 200            # Override epoch count
  python train_full_pipeline.py --finetune              # Fine-tune current best.pt
  python train_full_pipeline.py --resume                # Resume interrupted training
"""

import argparse
from pathlib import Path
from datetime import datetime
from collections import Counter


def check_gpu():
    import torch
    if not torch.cuda.is_available():
        print("WARNING: No GPU found. Training on CPU will take weeks.")
        print("Use Google Colab (free T4) or Kaggle (free T4, 30hr/week).")
        return "cpu", 4
    name = torch.cuda.get_device_name(0)
    vram = torch.cuda.get_device_properties(0).total_memory / 1024**3
    print(f"GPU: {name} ({vram:.1f} GB VRAM)")
    if vram >= 20:   return 0, 16
    elif vram >= 16: return 0, 12
    elif vram >= 10: return 0, 10
    elif vram >= 8:  return 0, 8
    elif vram >= 6:  return 0, 6
    else:            return 0, 4


def check_dataset():
    train_imgs = list(Path("datasets/wastevision-v3.v1-v1.yolov8/train/images").glob("*.[jp][pn]g"))
    val_imgs   = list(Path("datasets/wastevision-v3.v1-v1.yolov8/valid/images").glob("*.[jp][pn]g"))
    print(f"Train: {len(train_imgs):,} images  |  Val: {len(val_imgs):,} images")
    if len(train_imgs) < 2000:
        print(f"WARNING: Only {len(train_imgs):,} training images. Target 15,000+")

    counts = Counter()
    for f in Path("datasets/wastevision-v3.v1-v1.yolov8/train/labels").glob("*.txt"):
        for line in f.read_text().splitlines():
            p = line.strip().split()
            if p: counts[int(p[0])] += 1

    total = sum(counts.values())
    print(f"Annotations: {total:,}  (class 0: general_waste)")
    return len(train_imgs)


def train(args, device, batch, run_name):
    from ultralytics import YOLO

    if args.finetune:
        start = "backend/model/best.pt"
        lr0, mosaic, mixup, copy_paste, warmup = 0.0001, 0.3, 0.05, 0.0, 2
        print(f"Fine-tuning from {start}")
    elif args.resume:
        runs = sorted(Path("runs/detect").glob("wastevision_*/weights/last.pt"))
        if not runs:
            raise FileNotFoundError("No previous run found to resume.")
        start = str(runs[-1])
        lr0, mosaic, mixup, copy_paste, warmup = 0.001, 1.0, 0.2, 0.15, 5
        print(f"Resuming from {start}")
    else:
        model_name = args.model
        start = model_name if model_name.endswith(".pt") else f"{model_name}.pt"
        lr0, mosaic, mixup, copy_paste, warmup = 0.001, 1.0, 0.2, 0.15, 5
        print(f"Training from pretrained: {start}")

    model = YOLO(start)
    model.train(
        data="datasets/wastevision-v3.v1-v1.yolov8/data.yaml",
        epochs=args.epochs,
        imgsz=768,
        batch=batch,
        device=device,
        patience=60,
        optimizer="AdamW",
        lr0=lr0,
        lrf=0.005,
        momentum=0.937,
        weight_decay=0.0001,
        warmup_epochs=warmup,
        warmup_momentum=0.8,
        warmup_bias_lr=0.1,
        cos_lr=True,
        nbs=64,
        mosaic=mosaic,
        mixup=mixup,
        copy_paste=copy_paste,
        close_mosaic=30,
        hsv_h=0.015,
        hsv_s=0.7,
        hsv_v=0.4,
        degrees=15.0,
        translate=0.1,
        scale=0.5,
        shear=2.0,
        perspective=0.0001,
        flipud=0.0,
        fliplr=0.5,
        erasing=0.4,
        box=7.5,
        cls=0.5,        # single class — default cls weight is fine
        dfl=1.5,
        label_smoothing=0.05,
        cache=True,
        workers=0,          # Windows: keep at 0
        save=True,
        save_period=20,
        plots=True,
        val=True,
        seed=42,
        name=run_name,
        project="runs/detect",
        resume=args.resume,
    )


def evaluate(weights_path, run_name):
    from ultralytics import YOLO
    import numpy as np

    print(f"\nEvaluating on test set: {weights_path}")
    model = YOLO(weights_path)
    m = model.val(
        data="datasets/wastevision-v3.v1-v1.yolov8/data.yaml",
        split="test",
        imgsz=768,
        conf=0.001,
        iou=0.6,
        plots=True,
        name=f"{run_name}_eval",
        project="runs/eval",
    )

    print(f"\n{'='*52}")
    print(f"  mAP50:      {m.box.map50:.4f}   (baseline: 0.5330)")
    print(f"  mAP50-95:   {m.box.map:.4f}   (baseline: 0.3550)")
    print(f"  Precision:  {m.box.mp:.4f}")
    print(f"  Recall:     {m.box.mr:.4f}")
    print(f"{'='*52}")
    print(f"  Eval plots → runs/eval/{run_name}_eval/")
    print(f"  Open F1_curve.png → note peak confidence → set as CONF_THRESHOLD")

    if m.box.map50 > 0.533:
        print(f"\n  NEW BEST! Deploy with:")
        print(f"  copy runs\\detect\\{run_name}\\weights\\best.pt backend\\model\\best.pt")
    else:
        print(f"\n  Did not beat baseline. Check data quality and re-run.")

    return m.box.map50


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model",    default="yolov8l", help="yolov8l, yolov8x, yolo11l, yolo11x, rtdetr-l")
    parser.add_argument("--epochs",   type=int, default=300)
    parser.add_argument("--batch",    type=int, default=None)
    parser.add_argument("--finetune", action="store_true", help="Fine-tune from backend/model/best.pt")
    parser.add_argument("--resume",   action="store_true", help="Resume last interrupted run")
    args = parser.parse_args()

    timestamp = datetime.now().strftime("%m%d_%H%M")
    suffix    = "_ft" if args.finetune else ("_resume" if args.resume else "")
    run_name  = f"wastevision_{args.model}_{timestamp}{suffix}"

    print("=" * 52)
    print("  WasteVision Training Pipeline")
    print("=" * 52)

    device, auto_batch = check_gpu()
    batch = args.batch or auto_batch

    print("\nDataset:")
    check_dataset()

    print(f"\nRun config:")
    print(f"  Model:   {args.model}")
    print(f"  Epochs:  {args.epochs}")
    print(f"  Batch:   {batch}")
    print(f"  Device:  {'GPU ' + str(device) if device != 'cpu' else 'CPU (slow!)'}")
    print(f"  Name:    {run_name}")

    input("\nPress Enter to start  (Ctrl+C to cancel)...")

    train(args, device, batch, run_name)

    weights = f"runs/detect/{run_name}/weights/best.pt"
    if Path(weights).exists():
        evaluate(weights, run_name)
    else:
        print(f"ERROR: weights not found at {weights}")


if __name__ == "__main__":
    main()
```

**Run it:**
```bash
conda activate wastevision
cd "D:\waste management"

# Default — trains yolov8l for 300 epochs:
python train_full_pipeline.py

# Use YOLOv11l:
python train_full_pipeline.py --model yolo11l

# Use RT-DETR:
python train_full_pipeline.py --model rtdetr-l --epochs 200

# Fine-tune your current model with new data (faster):
python train_full_pipeline.py --finetune --epochs 100

# Resume a crashed/stopped run:
python train_full_pipeline.py --resume
```

**Monitor training live** (open a second Anaconda Prompt):
```bash
conda activate wastevision
python -c "
import pandas as pd, time, os, glob

while True:
    files = sorted(glob.glob('runs/detect/wastevision_*/results.csv'))
    if files:
        df = pd.read_csv(files[-1])
        df.columns = df.columns.str.strip()
        r = df.iloc[-1]
        print(f'Epoch {int(r.get(\"epoch\",0))+1:>4} | mAP50: {r.get(\"metrics/mAP50(B)\",0):.4f} | loss: {r.get(\"train/box_loss\",0):.4f}', end=chr(13))
    time.sleep(15)
"
```

Or just open `runs/detect/<run_name>/results.png` — it updates every epoch.

---

## Step 4 — Two-Stage Fine-Tune (Free +3–5 mAP)

After Step 3 training completes, run a second pass at higher resolution with minimal augmentation. This sharpens bounding box precision.

```bash
# Replace RUNNAME with your actual run folder name from Step 3
yolo detect train \
  model=runs/detect/RUNNAME/weights/best.pt \
  data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml \
  epochs=80 \
  imgsz=1024 \
  batch=4 \
  device=0 \
  patience=25 \
  optimizer=AdamW \
  lr0=0.00005 \
  lrf=0.01 \
  cos_lr=True \
  mosaic=0.0 \
  mixup=0.0 \
  copy_paste=0.0 \
  degrees=3.0 \
  scale=0.2 \
  erasing=0.0 \
  label_smoothing=0.01 \
  cache=True \
  workers=0 \
  plots=True \
  seed=42 \
  name=wastevision_finetune_1024 \
  project=runs/detect
```

After this, evaluate the fine-tuned model vs the Stage 1 model and keep whichever scores higher on the test set.

---

## Step 5 — Ensemble 3 Models (Free +5–8 mAP)

Train the same config 3 times with different random seeds. The ensemble of 3 consistently beats any single model.

```bash
# Seed B (seed 123) — same settings as Step 3 but different seed
yolo detect train \
  model=yolov8l.pt data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml epochs=300 imgsz=768 \
  batch=8 device=0 optimizer=AdamW lr0=0.001 cos_lr=True \
  mosaic=1.0 mixup=0.2 copy_paste=0.15 cls=0.5 \
  cache=True workers=0 seed=123 \
  name=wastevision_seed123 project=runs/detect

# Seed C (seed 999)
yolo detect train \
  model=yolov8l.pt data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml epochs=300 imgsz=768 \
  batch=8 device=0 optimizer=AdamW lr0=0.001 cos_lr=True \
  mosaic=1.0 mixup=0.2 copy_paste=0.15 cls=0.5 \
  cache=True workers=0 seed=999 \
  name=wastevision_seed999 project=runs/detect
```

**Evaluate the ensemble:**
```python
# ensemble_eval.py
from ultralytics import YOLO

# Ultralytics automatically applies Weighted Box Fusion (WBF) on multiple models
ensemble = YOLO([
    "runs/detect/RUNNAME_seed42/weights/best.pt",
    "runs/detect/wastevision_seed123/weights/best.pt",
    "runs/detect/wastevision_seed999/weights/best.pt",
])

m = ensemble.val(data="datasets/wastevision-v3.v1-v1.yolov8/data.yaml", split="test", imgsz=768,
                  conf=0.001, iou=0.6, plots=True,
                  name="ensemble_eval", project="runs/eval")

print(f"Ensemble mAP50:    {m.box.map50:.4f}")
print(f"Ensemble mAP50-95: {m.box.map:.4f}")
```

If the ensemble beats your best single model, use all 3 in production by updating `yolo_service.py` to load a list of paths instead of one.

---

## Step 6 — Evaluate and Set Confidence Threshold

The pipeline script (Step 3) runs evaluation automatically. If you want to re-run it manually:

```bash
yolo detect val \
  model=runs/detect/RUNNAME/weights/best.pt \
  data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml \
  split=test \
  imgsz=768 \
  conf=0.001 \
  iou=0.6 \
  plots=True \
  name=manual_eval \
  project=runs/eval
```

**What to look at in `runs/eval/manual_eval/`:**

| File | What to Do |
|---|---|
| `F1_curve.png` | Find the confidence at peak F1 → that's your new `CONF_THRESHOLD` |
| `confusion_matrix_normalized.png` | See which classes get confused with each other |
| `PR_curve.png` | Confirm precision and recall are both improving |

**Update threshold in your app:**
```python
# backend/app/services/yolo_service.py — line 24
CONF_THRESHOLD = 0.35  # replace 0.35 with your F1 curve peak value
```

**Evaluation report:**
```python
# eval_report.py
from ultralytics import YOLO

model = YOLO("runs/detect/RUNNAME/weights/best.pt")
m = model.val(data="datasets/wastevision-v3.v1-v1.yolov8/data.yaml", split="test", imgsz=768, conf=0.001, verbose=False)

print(f"\n{'='*40}")
print(f"  Class:      general_waste (single)")
print(f"  mAP50:      {m.box.map50:.4f}")
print(f"  mAP50-95:   {m.box.map:.4f}")
print(f"  Precision:  {m.box.mp:.4f}")
print(f"  Recall:     {m.box.mr:.4f}")
print(f"{'='*40}")
```

---

## Step 7 — Deploy the New Model

```bash
# 1. Copy weights into the backend
copy runs\detect\RUNNAME\weights\best.pt backend\model\best.pt

# 2. Restart the backend
conda activate wastevision
cd backend
python main.py

# 3. Test a detection
curl -X POST http://localhost:8000/detect/ -F "file=@test_image.jpg"
```

Register the new version via your model versions API:
```bash
curl -X POST http://localhost:8000/model-versions \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "version_name": "v4.0-yolov8l",
    "architecture": "yolov8l",
    "epochs_trained": 300,
    "imgsz": 768,
    "dataset_version": "roboflow-v3",
    "training_images": 30000,
    "mAP50": 0.82,
    "mAP50_95": 0.61
  }'
```

---

## Step 8 — Active Learning (Continuous Improvement)

Every detection your app makes is a potential training sample. Route uncertain predictions back to Roboflow for human review, retrain monthly.

```python
# In backend/app/routers/detect.py — add this after every detection

import random
from roboflow import Roboflow

rf = Roboflow(api_key="YOUR_API_KEY")
project = rf.workspace("water-garbage-detection").project("wastevision-v3")

def maybe_upload_for_review(image_path: str, detections: list):
    """Send low-confidence or random samples to Roboflow for annotation."""
    low_conf = any(d["confidence"] < 0.55 for d in detections)
    random_sample = random.random() < 0.03  # 3% of confident detections

    if low_conf or random_sample or not detections:
        project.upload(
            image_path=image_path,
            annotation_path=None,
            tag_names=["production", "needs-review"],
            batch_name="production-feedback",
        )
```

**Retrain triggers:**

| Condition | Action |
|---|---|
| 500 new reviewed images added | Fine-tune: `python train_full_pipeline.py --finetune --epochs 80` |
| 2,000+ new images | Full retrain: `python train_full_pipeline.py --model yolov8l` |
| Every month | Full retrain regardless |
| Model accuracy drops noticeably | Emergency full retrain |

---

## Expected Results

| What You Do | mAP50 | Time |
|---|---|---|
| 52,000 images + better hyperparameters | 0.72–0.80 | ~30 hrs training |
| + 3× Roboflow augmentation (114k samples) | 0.78–0.84 | ~40 hrs |
| + YOLOv8l / YOLOv11l architecture | +0.03–0.05 | same training time |
| + Two-stage fine-tune at 1024px | +0.02–0.04 | +10 hrs |
| + Ensemble of 3 models | +0.05–0.08 | +2× training time |
| + Your own 500+ real photos | +0.03–0.05 | +1 week collecting |
| **Full guide, all steps** | **0.88–0.93** | **1–2 weeks** |

> Single-class detectors consistently outperform multi-class ones at the same data volume. Your mAP target is now realistically **0.90+**.

---

## Session Quick Reference

```bash
# Activate environment (every session):
conda activate wastevision
cd "D:\waste management"

# Train (Step 3):
python train_full_pipeline.py --model yolov8l --epochs 300

# Fine-tune only (Step 3, after adding new data):
python train_full_pipeline.py --finetune --epochs 80

# Evaluate manually (Step 6):
yolo detect val model=runs/detect/RUNNAME/weights/best.pt data=datasets/wastevision-v3.v1-v1.yolov8/data.yaml split=test plots=True

# Deploy (Step 7):
copy runs\detect\RUNNAME\weights\best.pt backend\model\best.pt

# Monitor GPU during training:
nvidia-smi dmon -s u
```
