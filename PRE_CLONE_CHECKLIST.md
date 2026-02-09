# Pre-Clone Checklist for Your Friend

Before cloning the repository, your friend should have:

## ✅ System Requirements

- [ ] **Git installed**
  - Check: `git --version`
  - Windows: https://git-scm.com/download/win
  - macOS: `brew install git` or https://git-scm.com/download/mac
  - Linux: `sudo apt-get install git`

- [ ] **Python 3.8 or newer**
  - Check: `python --version`
  - Download: https://www.python.org/downloads/
  - Make sure to check "Add Python to PATH" during installation

- [ ] **pip (comes with Python)**
  - Check: `pip --version`

## 📋 Optional But Recommended

- [ ] **Visual Studio Code** (or any code editor)
  - Download: https://code.visualstudio.com/
  - Optional extensions: Python, Thunder Client (for API testing)

- [ ] **Postman** (for testing API)
  - Download: https://www.postman.com/downloads/
  - OR use curl/Thunder Client

## 🔐 Supabase Account (Required)

- [ ] Create free account at https://app.supabase.com
- [ ] Create a new project
- [ ] Get API credentials from: Settings → API
- [ ] Have ready:
  - Project URL
  - Publishable Key (anon)

## 📥 Files to Request from You

Before cloning, your friend needs to ask you for:

1. **Model weights file** (missing from repo due to size)

   ```
   runs/detect/waste_v2/weights/best.pt
   ```

   - File size: ~149MB
   - Location: Place in the same path after cloning

2. **Or**: Directory containing trained model (`runs/` folder)

## 🚀 Quick Clone & Setup

Once prerequisites are ready:

```bash
# 1. Clone
git clone <your-github-url>
cd waste-management

# 2. Windows: Run setup.bat (double-click)
# macOS/Linux: Run ./setup.sh

# 3. Add .env credentials
# Edit backend/.env with Supabase keys

# 4. Run
python backend\main.py    # Windows
python backend/main.py    # macOS/Linux
```

---

## 💬 What to Tell Your Friend

> _"Clone the repo, run setup script, add your Supabase keys to .env, and ask me for the model weights file. Then you're ready to go!"_

### Quick Commands They'll Use:

```bash
# Activate environment
cd backend
./venv/Scripts/activate     # Windows
source venv/bin/activate    # macOS/Linux

# Run API
python main.py

# Test API
curl http://localhost:8000/
```

---

## 🆘 If They Get Stuck

**Most Common Issues:**

1. **"ModuleNotFoundError"** → Haven't activated venv
2. **"No such file: best.pt"** → Need to request model weights from you
3. **"Supabase connection failed"** → Wrong credentials in .env

---

**Everything else is documented in README.md and SETUP_GUIDE.md!** ✅
