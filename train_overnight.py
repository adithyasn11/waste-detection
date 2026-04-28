"""
WasteVision — Overnight Training Script
Model:   YOLOv8l (best accuracy for RTX 4060 8GB)
Data:    115,464 training images · 1 class (general_waste)
Runtime: ~8–14 hours

Run:
    conda activate wastevision
    cd "D:\\waste management"
    python train_overnight.py
"""

import os
import sys
import time
import shutil
import ctypes
import subprocess
import logging
from pathlib import Path
from datetime import datetime

# ─── Config ───────────────────────────────────────────────────────────────────

DATA_YAML    = "D:/waste management/datasets/wastevision-v3.v1-v1.yolov8/data.yaml"
MODEL        = "yolov8m.pt"
EPOCHS       = 200
IMGSZ        = 512               # 512px: 1.6× faster than 640, fine for waste detection
DEVICE       = 0
WORKERS      = 0                  # Windows must be 0
PATIENCE     = 25                # stop after 25 non-improving epochs
SAVE_PERIOD  = 5
SEED         = 42
FRACTION     = 0.18              # 18% ≈ 20k images/epoch → ~10 min/epoch on RTX 4060
PROJECT_DIR  = "runs/detect"

TIMESTAMP    = datetime.now().strftime("%m%d_%H%M")
RUN_NAME     = f"wastevision_yolov8m_{TIMESTAMP}"
LOG_FILE     = f"training_log_{TIMESTAMP}.txt"

TRAIN_DIR    = Path("datasets/wastevision-v3.v1-v1.yolov8/train/images")
VALID_DIR    = Path("datasets/wastevision-v3.v1-v1.yolov8/valid/images")
TEST_DIR     = Path("datasets/wastevision-v3.v1-v1.yolov8/test/images")

# ─── Logging ──────────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.FileHandler(LOG_FILE, encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)
log = logging.getLogger()


# ─── Windows: prevent sleep + set high performance power plan ─────────────────

def setup_windows():
    # Prevent sleep/screen off
    ES_CONTINUOUS       = 0x80000000
    ES_SYSTEM_REQUIRED  = 0x00000001
    ES_DISPLAY_REQUIRED = 0x00000002
    ctypes.windll.kernel32.SetThreadExecutionState(
        ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
    )
    log.info("Windows sleep: DISABLED for duration of training")

    # Set High Performance power plan so CPU/GPU don't throttle overnight
    try:
        subprocess.run(
            ["powercfg", "/setactive", "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"],
            capture_output=True, timeout=5
        )
        log.info("Windows power plan: HIGH PERFORMANCE")
    except Exception:
        log.info("Windows power plan: could not change (not critical)")


def restore_windows():
    ES_CONTINUOUS = 0x80000000
    ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS)
    # Restore balanced power plan
    try:
        subprocess.run(
            ["powercfg", "/setactive", "381b4222-f694-41f0-9685-ff5bb260df2e"],
            capture_output=True, timeout=5
        )
    except Exception:
        pass
    log.info("Windows sleep: RESTORED")


# ─── Pre-flight checks ────────────────────────────────────────────────────────

def find_best_batch(vram_gb: float) -> int:
    """Pick batch size based on available VRAM with a safety margin."""
    # YOLOv8m at 512px with AMP (FP16): ~0.40GB per batch item
    # Leave 1.5GB headroom for Windows + display
    usable = vram_gb - 1.5
    batch  = max(2, int(usable / 0.40))
    batch  = min(batch, 16)  # cap at 16
    return batch


def check_disk_space(min_gb: float = 20.0):
    free_gb = shutil.disk_usage("D:/").free / 1024**3
    log.info(f"Disk free:  {free_gb:.1f} GB  (need ≥ {min_gb} GB)")
    if free_gb < min_gb:
        log.error(f"Not enough disk space. Free up at least {min_gb} GB on D: before training.")
        sys.exit(1)


def preflight() -> int:
    import torch

    log.info("=" * 62)
    log.info("  WasteVision — Overnight Training")
    log.info(f"  Started: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    log.info("=" * 62)

    # ── GPU ──
    if not torch.cuda.is_available():
        log.error("No CUDA GPU found. Cannot train overnight without GPU.")
        sys.exit(1)

    gpu_name = torch.cuda.get_device_name(0)
    vram     = torch.cuda.get_device_properties(0).total_memory / 1024**3
    free_vram= (torch.cuda.get_device_properties(0).total_memory
                - torch.cuda.memory_allocated(0)) / 1024**3
    log.info(f"GPU:        {gpu_name}")
    log.info(f"VRAM:       {vram:.1f} GB total  |  {free_vram:.1f} GB free")
    log.info(f"CUDA:       {torch.version.cuda}")
    log.info(f"PyTorch:    {torch.__version__}")

    # ── Batch size ──
    batch = find_best_batch(vram)
    log.info(f"Batch size: {batch}  (auto-selected for {vram:.0f}GB VRAM)")

    # ── Disk ──
    check_disk_space(min_gb=20.0)

    # ── Dataset ──
    if not Path(DATA_YAML).exists():
        log.error(f"data.yaml missing: {DATA_YAML}")
        sys.exit(1)

    n_train = len(list(TRAIN_DIR.glob("*.[jp][pn]g")))
    n_valid = len(list(VALID_DIR.glob("*.[jp][pn]g")))
    n_test  = len(list(TEST_DIR.glob("*.[jp][pn]g")))

    if n_train == 0:
        log.error(f"No training images found in {TRAIN_DIR}")
        sys.exit(1)

    log.info(f"Train:      {n_train:,} images")
    log.info(f"Valid:      {n_valid:,} images")
    log.info(f"Test:       {n_test:,} images")
    log.info(f"Class:      general_waste (single class)")

    # ── Training config ──
    steps_per_epoch = int(n_train * FRACTION) // batch
    secs_per_step   = 0.028        # ~28ms per step on RTX 4060 at 512px yolov8m with AMP
    hrs_estimate    = steps_per_epoch * secs_per_step * EPOCHS / 3600

    log.info("")
    log.info(f"Model:      {MODEL}")
    log.info(f"Fraction:   {FRACTION:.0%}  (~{int(n_train * FRACTION):,} images/epoch)")
    log.info(f"Epochs:     {EPOCHS}  (patience: {PATIENCE} — likely stops earlier)")
    log.info(f"Image size: {IMGSZ}×{IMGSZ}")
    log.info(f"Optimizer:  AdamW  |  lr: 0.001 → cosine decay")
    log.info(f"AMP:        ON  (FP16 — saves VRAM, faster training)")
    log.info(f"Run name:   {RUN_NAME}")
    log.info(f"Log file:   {LOG_FILE}")
    log.info("")
    log.info(f"Estimated:  {hrs_estimate:.0f} hours worst case")
    log.info(f"            (early stopping likely kicks in around epoch 150–200)")
    log.info("")

    return batch


# ─── Training ─────────────────────────────────────────────────────────────────

def train(batch: int):
    from ultralytics import YOLO
    import torch

    log.info("Loading YOLOv8l weights...")
    model = YOLO(MODEL)

    log.info("=" * 62)
    log.info("  TRAINING STARTED — do not close this window")
    log.info(f"  Watch progress: runs/detect/{RUN_NAME}/results.png")
    log.info("=" * 62)

    start = time.time()

    try:
        model.train(
            # ── Data ──────────────────────────────────────────────
            data         = DATA_YAML,
            imgsz        = IMGSZ,
            fraction     = FRACTION,      # ~20k images/epoch → ~10 min/epoch on RTX 4060

            # ── Training loop ─────────────────────────────────────
            epochs       = EPOCHS,
            batch        = batch,
            device       = DEVICE,
            workers      = WORKERS,
            patience     = PATIENCE,
            seed         = SEED,
            exist_ok     = True,         # don't crash if folder exists

            # ── Optimizer ─────────────────────────────────────────
            optimizer    = "AdamW",
            lr0          = 0.001,        # initial LR
            lrf          = 0.005,        # final LR = lr0 * lrf
            momentum     = 0.937,
            weight_decay = 0.0001,
            cos_lr       = True,         # cosine annealing schedule
            nbs          = 64,           # nominal batch size for LR scaling

            # ── Warmup ────────────────────────────────────────────
            warmup_epochs    = 5,
            warmup_momentum  = 0.8,
            warmup_bias_lr   = 0.1,

            # ── Augmentation ──────────────────────────────────────
            mosaic       = 1.0,          # 4-image mosaic (huge diversity boost)
            mixup        = 0.15,         # blend 2 images
            copy_paste   = 0.1,          # paste objects from other images
            close_mosaic = 30,           # disable mosaic last 30 epochs for stability
            hsv_h        = 0.015,        # hue shift
            hsv_s        = 0.7,          # saturation shift
            hsv_v        = 0.4,          # brightness shift
            degrees      = 15.0,         # rotation
            translate    = 0.1,          # translation
            scale        = 0.5,          # scale ±50%
            shear        = 2.0,          # shear
            perspective  = 0.0001,       # perspective warp
            flipud       = 0.0,          # no vertical flip (waste has gravity)
            fliplr       = 0.5,          # 50% horizontal flip
            erasing      = 0.4,          # random erase (occlusion robustness)

            # ── Loss weights (tuned for single-class detection) ───
            box              = 7.5,      # localisation loss weight
            cls              = 0.5,      # classification loss (low — 1 class)
            dfl              = 1.5,      # distribution focal loss
            label_smoothing  = 0.05,     # soft labels — better calibration

            # ── Saving ────────────────────────────────────────────
            project      = PROJECT_DIR,
            name         = RUN_NAME,
            save         = True,
            save_period  = SAVE_PERIOD,  # checkpoint every 5 epochs
            plots        = True,

            # ── Validation ────────────────────────────────────────
            val          = True,
            verbose      = True,

            # ── Performance ───────────────────────────────────────
            amp          = True,         # FP16 mixed precision — less VRAM, faster
            cache        = False,        # 115k images too large to cache in RAM
        )

    except RuntimeError as e:
        if "out of memory" in str(e).lower():
            log.error("")
            log.error("CUDA OUT OF MEMORY!")
            log.error(f"Current batch size {batch} is too large.")
            log.error(f"Retry with: python train_overnight.py  (it will pick batch={max(2, batch-2)})")
            torch.cuda.empty_cache()
            sys.exit(1)
        raise

    elapsed = (time.time() - start) / 3600
    log.info("")
    log.info(f"Training finished in {elapsed:.2f} hours")


# ─── Evaluation ───────────────────────────────────────────────────────────────

def evaluate():
    from ultralytics import YOLO

    weights = Path(PROJECT_DIR) / RUN_NAME / "weights" / "best.pt"
    if not weights.exists():
        log.error(f"best.pt not found at {weights}")
        return

    log.info("")
    log.info("Running final evaluation on held-out test set...")
    model = YOLO(str(weights))

    m = model.val(
        data    = DATA_YAML,
        split   = "test",
        imgsz   = IMGSZ,
        conf    = 0.001,
        iou     = 0.6,
        plots   = True,
        name    = f"{RUN_NAME}_test_eval",
        project = "runs/eval",
        verbose = False,
    )

    map50    = m.box.map50
    map5095  = m.box.map
    prec     = m.box.mp
    recall   = m.box.mr

    log.info("")
    log.info("=" * 62)
    log.info("  FINAL RESULTS — TEST SET")
    log.info("=" * 62)
    log.info(f"  mAP50:      {map50:.4f}   (old model: 0.5330)")
    log.info(f"  mAP50-95:   {map5095:.4f}   (old model: 0.3550)")
    log.info(f"  Precision:  {prec:.4f}")
    log.info(f"  Recall:     {recall:.4f}")
    log.info("=" * 62)
    log.info("")

    improvement = (map50 - 0.533) / 0.533 * 100
    if map50 > 0.533:
        log.info(f"  IMPROVED by {improvement:.1f}% over old model!")
    else:
        log.info(f"  Did not beat baseline. Check training curves.")

    log.info("")
    log.info("  NEXT STEPS WHEN YOU WAKE UP:")
    log.info(f"  1. Open: runs/eval/{RUN_NAME}_test_eval/F1_curve.png")
    log.info(f"     Find the confidence value at peak F1 — that is your new threshold.")
    log.info(f"  2. Update: backend/app/services/yolo_service.py  line 24")
    log.info(f"     CONF_THRESHOLD = <value from F1 curve>")
    log.info(f"  3. Deploy:")
    log.info(f'     copy "{weights}" backend\\model\\best.pt')
    log.info(f"  4. Restart backend: cd backend && python main.py")
    log.info("")
    log.info(f"  Full eval plots: runs/eval/{RUN_NAME}_test_eval/")
    log.info(f"  Training plots:  runs/detect/{RUN_NAME}/")
    log.info(f"  Log file:        {LOG_FILE}")


# ─── Main ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    setup_windows()
    batch = None

    try:
        batch = preflight()

        log.info("Starting in 10 seconds — press Ctrl+C to cancel")
        log.info("")
        for i in range(10, 0, -1):
            print(f"\r  {i}...", end="", flush=True)
            time.sleep(1)
        print("\r  GO!   ")
        log.info("")

        train(batch)
        evaluate()

        log.info("All done. Check your results in the morning!")

    except KeyboardInterrupt:
        log.info("")
        log.info("Training cancelled by user.")
        if batch and Path(PROJECT_DIR).exists():
            last_weights = list(Path(PROJECT_DIR).glob(f"{RUN_NAME}/weights/last.pt"))
            if last_weights:
                log.info("To resume from where you stopped:")
                log.info(f"  yolo detect train resume=True model=\"{last_weights[0]}\"")

    except SystemExit:
        pass   # already logged

    except Exception as e:
        log.exception(f"Unexpected error: {e}")

    finally:
        restore_windows()
        log.info(f"Log saved: {LOG_FILE}")
