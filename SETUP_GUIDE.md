# Setup Instructions for Windows PowerShell

This quick start guide helps your friend get the project running in minutes.

## 🪟 Windows Setup (Fastest Way)

### Option A: Automated Setup (Recommended)

```powershell
# Double-click setup.bat in the project root
# OR run from PowerShell:
.\setup.bat
```

The script will:

- ✅ Create virtual environment
- ✅ Install all dependencies
- ✅ Create .env file from template
- ✅ Show next steps

### Option B: Manual Setup

#### 1. Create Virtual Environment

```powershell
python -m venv backend\venv
backend\venv\Scripts\Activate.ps1
```

If you get an error about execution policy:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

#### 2. Install Dependencies

```powershell
cd backend
pip install -r requirements.txt
```

#### 3. Create .env File

```powershell
copy .env.example .env
# Then edit .env with your Supabase credentials
```

#### 4. Run the Server

```powershell
python main.py
```

---

## 🐧 macOS/Linux Setup

### Option A: Automated Setup

```bash
chmod +x setup.sh
./setup.sh
```

### Option B: Manual Setup

```bash
# Create and activate venv
python3 -m venv backend/venv
source backend/venv/bin/activate

# Install dependencies
cd backend
pip install -r requirements.txt

# Create .env
cp .env.example .env
# Edit .env with your Supabase credentials

# Run server
python main.py
```

---

## 🔧 Post-Setup Checklist

- [ ] `.env` file created and configured
- [ ] Supabase URL and key added to `.env`
- [ ] Model weights in place (ask you for file)
- [ ] Virtual environment activated
- [ ] Dependencies installed (`pip list` to verify)
- [ ] Server running without errors

---

## ✅ Verify Installation

Test the API:

```bash
# Check if server is running
curl http://localhost:8000/

# Should return: {"message": "Waste Detection API Running 🚀"}
```

If successful, your friend is ready to start using the system!

---

## 📞 If Something Fails

1. **Check Python version:** `python --version` (needs 3.8+)
2. **Check venv activation:** Should see `(venv)` in terminal prompt
3. **Check dependencies:** `pip list | grep fastapi`
4. **Read error message:** Copy exact error and check troubleshooting in README.md

---

## 🚨 Common Issues

| Error                       | Fix                                                                         |
| --------------------------- | --------------------------------------------------------------------------- |
| `python: command not found` | Install Python or use `python3`                                             |
| `No module named 'fastapi'` | Activate venv, then `pip install -r requirements.txt`                       |
| `permission denied`         | Use `chmod +x setup.sh` then `./setup.sh`                                   |
| `ExecutionPolicy` (Windows) | Run: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` |

---

**That's it! Your friend should be all set! 🚀**
