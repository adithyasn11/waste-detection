# WasteVision — Full Deployment Guide

> S3 bucket and IAM credentials are already configured.  
> This guide covers: Backend + Model on Railway → Frontend on Vercel → wiring them together.

---

## Table of Contents

1. [Prerequisites Checklist](#1-prerequisites-checklist)
2. [Prepare the Backend for Production](#2-prepare-the-backend-for-production)
3. [Upload Model to S3](#3-upload-model-to-s3)
4. [Deploy Backend on Railway](#4-deploy-backend-on-railway)
5. [Deploy Frontend on Vercel](#5-deploy-frontend-on-vercel)
6. [Wire Everything Together](#6-wire-everything-together)
7. [Supabase Auth Configuration](#7-supabase-auth-configuration)
8. [Smoke Tests](#8-smoke-tests)
9. [Environment Variables Master Reference](#9-environment-variables-master-reference)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites Checklist

Before starting, confirm you have all of these:

- [ ] GitHub account — repo pushed and up to date
- [ ] Railway account — [railway.app](https://railway.app) (sign in with GitHub)
- [ ] Vercel account — [vercel.com](https://vercel.com) (sign in with GitHub)
- [ ] Supabase project URL + anon key + service role key
- [ ] AWS credentials ready: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, bucket name, region
- [ ] `backend/model/best.pt` file on your local machine (155 MB)

---

## 2. Prepare the Backend for Production

You need two new files in `backend/`. Create them exactly as shown.

### 2a. Create `backend/Dockerfile`

```dockerfile
FROM python:3.11-slim

# System libraries required by OpenCV and PyTorch
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxrender1 \
    libxext6 \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps first (layer cached unless requirements.txt changes)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy all backend source
COPY . .

EXPOSE 8000

# Download model from S3 if not present, then start server
CMD ["sh", "-c", "python download_model.py && uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1"]
```

> **Why `--workers 1`?** YOLOv8 loads into RAM once. Multiple workers would each load it separately and exhaust Railway's memory. One worker is correct.

---

### 2b. Create `backend/download_model.py`

This script runs on every container start. If `best.pt` already exists (Railway volume cache), it skips the download instantly.

```python
import os
import sys

MODEL_PATH = os.getenv("MODEL_PATH", "model/best.pt")

def download_model():
    if os.path.exists(MODEL_PATH):
        print(f"[model] Found {MODEL_PATH} — skipping download.")
        return

    print(f"[model] {MODEL_PATH} not found — downloading from S3...")

    try:
        import boto3
    except ImportError:
        print("[model] boto3 not installed. Cannot download model.", file=sys.stderr)
        sys.exit(1)

    bucket = os.getenv("AWS_S3_BUCKET_NAME")
    region = os.getenv("AWS_S3_REGION", "ap-south-1")
    key_id = os.getenv("AWS_ACCESS_KEY_ID")
    secret = os.getenv("AWS_SECRET_ACCESS_KEY")

    if not all([bucket, key_id, secret]):
        print("[model] Missing AWS env vars. Cannot download model.", file=sys.stderr)
        sys.exit(1)

    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

    s3 = boto3.client(
        "s3",
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        region_name=region,
    )

    s3.download_file(bucket, "models/best.pt", MODEL_PATH)
    print(f"[model] Downloaded to {MODEL_PATH} successfully.")


if __name__ == "__main__":
    download_model()
```

---

### 2c. Create `backend/.dockerignore`

Prevents the 155 MB model and local venv from being sent to Railway's builder:

```
venv/
__pycache__/
*.pyc
.env
.env.*
uploads/
model/
*.pt
.git/
```

---

### 2d. Commit and push everything

```bash
git add backend/Dockerfile backend/download_model.py backend/.dockerignore
git commit -m "feat: add Railway Dockerfile and model auto-download"
git push
```

---

## 3. Upload Model to S3

Your `best.pt` must live in S3 so the Railway container can fetch it on first boot.

**Option A — AWS CLI (fastest)**

```bash
aws s3 cp backend/model/best.pt s3://YOUR_BUCKET_NAME/models/best.pt \
  --region ap-south-1
```

**Option B — AWS Console**

1. Open your S3 bucket in the AWS console
2. Click **Create folder** → name it `models` → click Create
3. Open the `models/` folder → click **Upload** → Add file → select `best.pt` → Upload

Verify it uploaded:
```
https://YOUR_BUCKET_NAME.s3.ap-south-1.amazonaws.com/models/best.pt
```
(This URL does NOT need to be public — the backend downloads it using your IAM credentials.)

---

## 4. Deploy Backend on Railway

### 4a. Create a new Railway project

1. Go to [railway.app/new](https://railway.app/new)
2. Click **Deploy from GitHub repo**
3. Authorize Railway to access your GitHub account if prompted
4. Select your repository
5. Railway will show a root directory picker — set it to **`backend`**
6. Click **Deploy**

Railway detects the `Dockerfile` automatically and starts building.  
**First build takes 8–12 minutes** (PyTorch is 800 MB to install). Subsequent deploys are ~2 min.

---

### 4b. Set environment variables on Railway

While the first build runs, go to your service → **Variables** tab → click **Raw Editor** and paste all of these (fill in your real values):

```
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

AWS_ACCESS_KEY_ID=YOUR_AWS_KEY_ID
AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET
AWS_S3_BUCKET_NAME=YOUR_BUCKET_NAME
AWS_S3_REGION=ap-south-1

MODEL_PATH=model/best.pt

COOKIE_SECURE=true

ALLOWED_ORIGINS=https://PLACEHOLDER.vercel.app
```

> Set `ALLOWED_ORIGINS` to a placeholder for now. You will update it with the real Vercel URL in Step 6.

Click **Save** — Railway will automatically redeploy with the new variables.

---

### 4c. Generate a public domain

1. Go to your service → **Settings** tab → **Networking** section
2. Click **Generate Domain**
3. You get a URL like: `https://wastevision-backend-production.up.railway.app`
4. **Copy this URL** — you need it for Vercel.

---

### 4d. Verify the backend is alive

Open in your browser:
```
https://wastevision-backend-production.up.railway.app/health
```

Expected response:
```json
{"status": "ok"}
```

If it returns a 502, the container is still starting. Wait 1–2 minutes and try again.  
If it keeps failing, go to **Deployments** → click the latest deploy → **View Logs** to debug.

---

### 4e. (Optional but recommended) Attach a Railway Volume

This makes the model persist across redeploys so it doesn't re-download every time.

1. Railway dashboard → your project → **+ New** → **Volume**
2. Attach it to your backend service
3. Mount path: `/app/model`
4. After attaching, Railway will redeploy. On first start it downloads `best.pt` into the volume.
5. All future deploys find the file already there and skip the download instantly.

---

## 5. Deploy Frontend on Vercel

### 5a. Import project

1. Go to [vercel.com/new](https://vercel.com/new)
2. Click **Import Git Repository** → select your repo
3. Vercel will ask for the **Root Directory** — set it to **`frontend`**
4. Framework Preset: **Next.js** (auto-detected)
5. Build Command: `npm run build` (leave as default)
6. Output Directory: `.next` (leave as default)

---

### 5b. Set environment variables on Vercel

Before clicking Deploy, go to **Environment Variables** and add:

```
NEXT_PUBLIC_API_URL=https://wastevision-backend-production.up.railway.app

NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY

NEXT_PUBLIC_S3_BUCKET_NAME=YOUR_BUCKET_NAME
NEXT_PUBLIC_S3_REGION=ap-south-1
```

> Replace `NEXT_PUBLIC_API_URL` with your actual Railway domain from Step 4c.

---

### 5c. Deploy

Click **Deploy**. Vercel builds your Next.js app.  
Build takes ~2–3 minutes. When done you get:

```
https://wastevision.vercel.app
```
(or whatever name Vercel assigns — you can rename it in Project Settings → Domains)

---

## 6. Wire Everything Together

Now that you have both URLs, update the cross-references.

### 6a. Update Railway `ALLOWED_ORIGINS`

1. Railway → your backend service → **Variables**
2. Find `ALLOWED_ORIGINS` and change it to your real Vercel URL:
   ```
   ALLOWED_ORIGINS=https://wastevision.vercel.app
   ```
3. Click **Save** → Railway redeploys (takes ~1 min, no full rebuild)

### 6b. Verify CORS works

Open browser DevTools on your Vercel site, go to Network tab, and make any API call (e.g. visit the map page). The request to your Railway backend should return `200`, not a CORS error.

---

## 7. Supabase Auth Configuration

Supabase needs to know your production frontend URL so OAuth redirects and magic links work correctly.

1. Open [supabase.com](https://supabase.com) → your project → **Authentication** → **URL Configuration**

2. Set **Site URL**:
   ```
   https://wastevision.vercel.app
   ```

3. Add to **Redirect URLs** (click Add URL for each):
   ```
   https://wastevision.vercel.app/**
   https://wastevision.vercel.app/auth/callback
   https://wastevision.vercel.app/auth/login
   ```

4. If you use Google OAuth:
   - Google Cloud Console → your OAuth app → Authorized redirect URIs → add:
     ```
     https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback
     ```
   - This should already be set if Google OAuth worked locally — no change needed.

5. Click **Save**

---

## 8. Smoke Tests

Run these in order after both services are deployed and wired.

| # | Test | How | Expected |
|---|---|---|---|
| 1 | Backend health | `GET /health` in browser | `{"status":"ok"}` |
| 2 | Backend root | `GET /` in browser | JSON with `"status":"online"` |
| 3 | Frontend loads | Open your Vercel URL | Homepage renders, no blank screen |
| 4 | Login page | Navigate to `/auth/login` | Form renders, no console errors |
| 5 | Auth flow | Log in with an existing account | Redirects to correct dashboard |
| 6 | Submit report | Reporter login → Submit Report → upload a photo → Run AI Detection | Detection results appear |
| 7 | Report saved | After submit → My Reports | New report card visible |
| 8 | Live Map | Reporter → Live Map | Map loads with pins |
| 9 | S3 images | Open a report card image | Image loads from `*.s3.amazonaws.com` |
| 10 | Notifications | Notifications page | Page loads without error |

If any test fails, see the Troubleshooting section below.

---

## 9. Environment Variables Master Reference

### Backend (Railway)

| Variable | Description | Example |
|---|---|---|
| `SUPABASE_URL` | Your Supabase project URL | `https://abcdef.supabase.co` |
| `SUPABASE_KEY` | Supabase anon/public key | `eyJ...` |
| `SUPABASE_SERVICE_KEY` | Supabase service role key | `eyJ...` |
| `AWS_ACCESS_KEY_ID` | IAM user access key | `AKIA...` |
| `AWS_SECRET_ACCESS_KEY` | IAM user secret | `wJalr...` |
| `AWS_S3_BUCKET_NAME` | Your S3 bucket name | `wastevision-uploads` |
| `AWS_S3_REGION` | S3 bucket region | `ap-south-1` |
| `MODEL_PATH` | Path to YOLOv8 weights | `model/best.pt` |
| `COOKIE_SECURE` | HTTPS-only cookies | `true` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `https://wastevision.vercel.app` |

### Frontend (Vercel)

| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Railway backend URL | `https://wastevision-backend.up.railway.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | `https://abcdef.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | `eyJ...` |
| `NEXT_PUBLIC_S3_BUCKET_NAME` | S3 bucket name | `wastevision-uploads` |
| `NEXT_PUBLIC_S3_REGION` | S3 region | `ap-south-1` |

---

## 10. Troubleshooting

### Backend 502 / Not Found after deploy
- Go to Railway → Deployments → latest deploy → **View Logs**
- Look for `[model] Downloading...` — if it hangs here, your S3 credentials or bucket name are wrong
- Look for `uvicorn` startup line — if missing, a Python import failed

### Model not loading — `FileNotFoundError: model/best.pt`
- Check that `best.pt` was uploaded to S3 at key `models/best.pt` (not `model/best.pt`)
- Verify `AWS_S3_BUCKET_NAME` is set correctly in Railway variables
- SSH into Railway shell and run: `python download_model.py`

### CORS error in browser (`Access-Control-Allow-Origin`)
- Your Railway `ALLOWED_ORIGINS` doesn't match the exact Vercel URL
- Make sure there's no trailing slash: `https://wastevision.vercel.app` not `https://wastevision.vercel.app/`
- After updating the variable, Railway must finish its redeploy before it takes effect

### Login redirects to wrong URL / OAuth broken
- Supabase → Auth → URL Configuration → Site URL must be your Vercel production URL
- Add `https://yourapp.vercel.app/**` to Redirect URLs

### Images not loading (broken image icons)
- Check `NEXT_PUBLIC_S3_BUCKET_NAME` and `NEXT_PUBLIC_S3_REGION` are set on Vercel
- Verify your S3 bucket policy allows `s3:GetObject` for `Principal: "*"`
- Open the image URL directly — if it returns 403, the bucket policy is wrong

### Detection endpoint returns 500
- The model is loaded but crashing — go to Railway logs and look for Python traceback
- Usually caused by the uploaded image being corrupt or an unsupported format
- Confirm `ultralytics==8.4.12` is installed (check Railway build logs)

### Frontend build fails on Vercel
- Check the build log for the specific error
- Most common: missing env var — Vercel build needs `NEXT_PUBLIC_*` vars set **before** you click Deploy
- If it's a TypeScript error, run `cd frontend && npm run build` locally first to catch it before pushing

### Railway runs out of memory (OOM killed)
- YOLOv8m needs ~1.5 GB RAM minimum
- In Railway → your service → Settings → increase **Memory** to at least 2 GB
- This requires upgrading to Railway's `Starter` plan ($5/month credit included)

---

## Deployment Complete

Once all smoke tests pass your stack is live:

| Service | URL |
|---|---|
| **Frontend** | `https://wastevision.vercel.app` |
| **Backend API** | `https://wastevision-backend.up.railway.app` |
| **API Docs** | `https://wastevision-backend.up.railway.app/docs` |
| **Health** | `https://wastevision-backend.up.railway.app/health` |
