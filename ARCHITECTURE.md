# ✅ PROPER ARCHITECTURE - Frontend/Backend Separation

## 🏗️ **Architecture Overview**

```
┌─────────────────────┐
│   FRONTEND          │  Next.js (React)
│   Port 3000         │  - NO database access
│                     │  - NO Supabase credentials
│                     │  - ONLY calls backend API
└──────────┬──────────┘
           │
           │ HTTP/JSON
           │ (All requests)
           ↓
┌─────────────────────┐
│   BACKEND API       │  FastAPI (Python)
│   Port 8000         │  - Handles all business logic
│                     │  - Manages authentication
│                     │  - Controls database access
└──────────┬──────────┘
           │
           │ Supabase SDK
           │
           ↓
┌─────────────────────┐
│   SUPABASE          │  Database + Auth
│   (Cloud)           │  - PostgreSQL database
│                     │  - Authentication service
│                     │  - File storage
└─────────────────────┘
```

---

## ✅ **What Changed - Clean Separation**

### **Before (WRONG):**
```
Frontend → Backend API → Supabase ✅
Frontend → Supabase Auth directly ❌  (BAD!)
```

### **After (CORRECT):**
```
Frontend → Backend API → Supabase ✅
         (ALL requests)
```

**Now:**
- ✅ Frontend NEVER talks to Supabase directly
- ✅ Backend is the ONLY service that knows about Supabase
- ✅ You can swap databases without changing frontend
- ✅ Clean, proper microservice architecture

---

## 📁 **Files Modified**

### **Backend Changes:**

1. **`backend/app/routers/auth.py`** - Added OAuth endpoints:
   ```python
   GET  /auth/google/url       # Returns Google OAuth URL
   POST /auth/google/callback  # Handles OAuth callback
   ```

2. **`backend/.env`** - Added frontend URL:
   ```env
   FRONTEND_URL=http://localhost:3000  # For OAuth redirects
   ```

### **Frontend Changes:**

1. **`frontend/src/context/AuthContext.tsx`** - Updated Google login:
   ```typescript
   // OLD: Called Supabase directly
   // NEW: Calls backend API
   async function loginWithGoogle() {
     const res = await fetch(`${API_URL}/auth/google/url`);
     window.location.href = res.url;  // Backend gives us the URL
   }
   ```

2. **`frontend/src/app/auth/callback/page.tsx`** - Updated callback:
   ```typescript
   // OLD: Called Supabase to exchange code
   // NEW: Sends code to backend
   const res = await fetch(`${API_URL}/auth/google/callback?code=${code}`);
   ```

3. **`frontend/.env.local`** - Removed Supabase credentials:
   ```env
   # OLD: Had NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
   # NEW: Only has backend API URL
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```

4. **`frontend/src/lib/supabase.ts`** - DELETED ✅
   - No longer needed!
   - Frontend doesn't import Supabase at all

---

## 🔐 **All Authentication Flows (Through Backend)**

### **1. Email/Password Signup**
```
Frontend → POST /auth/signup → Backend → Supabase Auth
                              ↓
                         Creates user
                              ↓
                    Returns JWT token
```

### **2. Email/Password Login**
```
Frontend → POST /auth/login → Backend → Supabase Auth
                             ↓
                    Validates credentials
                             ↓
                    Returns JWT token
```

### **3. Google OAuth Login** ⭐ (NEW - Now through backend!)
```
Frontend → GET /auth/google/url → Backend → Supabase
                                  ↓
                         Gets OAuth URL
                                  ↓
Frontend redirects user to Google
                ↓
User authenticates with Google
                ↓
Google redirects to /auth/callback?code=xxx
                ↓
Frontend → POST /auth/google/callback → Backend → Supabase
                                        ↓
                              Exchanges code for session
                                        ↓
                                Returns JWT token
```

### **4. Token Refresh**
```
Frontend → POST /auth/refresh → Backend → Supabase
                               ↓
                      Refreshes token
                               ↓
                      Returns new token
```

### **5. Logout**
```
Frontend → POST /auth/logout → Backend → Supabase
                              ↓
                       Invalidates session
```

---

## 🎯 **Benefits of This Architecture**

### **1. Clean Separation** ✅
- Frontend is purely a UI layer
- Backend handles all business logic
- Database is completely abstracted

### **2. Security** ✅
- Frontend has NO database credentials
- Backend validates all requests
- Single point of authentication control

### **3. Flexibility** ✅
- Can switch from Supabase to PostgreSQL directly
- Can add Redis caching in backend
- Frontend doesn't care about backend implementation

### **4. Scalability** ✅
- Can deploy frontend and backend separately
- Can load balance backend independently
- Can add API gateway later

### **5. Testing** ✅
- Frontend can be tested with mock API
- Backend can be tested independently
- Clear API contract between services

---

## 📋 **Environment Variables**

### **Frontend (`frontend/.env.local`):**
```env
# ONLY ONE variable - the backend API URL
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### **Backend (`backend/.env`):**
```env
# Supabase credentials (only backend knows these)
SUPABASE_URL=https://htudsmumyizykvauhoxx.supabase.co
SUPABASE_KEY=your_full_anon_key_here

# Frontend URL for OAuth redirects
FRONTEND_URL=http://localhost:3000

# Database connection
DATABASE_URL=postgresql://...
```

---

## 🔄 **API Contract**

### **Authentication Endpoints:**

| Endpoint | Method | Frontend Sends | Backend Returns |
|----------|--------|----------------|-----------------|
| `/auth/signup` | POST | email, password, role | access_token, user |
| `/auth/login` | POST | email, password | access_token, user |
| `/auth/google/url` | GET | - | { url: "https://..." } |
| `/auth/google/callback` | POST | code (query param) | access_token, user |
| `/auth/refresh` | POST | refresh_token | access_token |
| `/auth/logout` | POST | access_token | { status: "logged_out" } |
| `/auth/me` | GET | Authorization header | user profile |

### **Other Endpoints:**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/detect` | POST | Upload image for ML detection |
| `/map/pins` | GET | Get waste report locations |
| `/reports/submit` | POST | Submit waste report |

All follow same pattern: Frontend → Backend → Database

---

## 🚀 **How to Run**

```bash
# Start both servers
npm run dev
```

**Or separately:**

```bash
# Backend (Terminal 1)
cd backend
venv\Scripts\activate
python main.py

# Frontend (Terminal 2)
cd frontend
npm run dev
```

**Test Google OAuth:**
1. Go to http://localhost:3000/auth/login
2. Click "Sign in with Google"
3. Frontend calls `/auth/google/url` → Backend returns Google URL
4. User authenticates with Google
5. Google redirects to `/auth/callback?code=xxx`
6. Frontend sends code to `/auth/google/callback`
7. Backend exchanges code with Supabase
8. Backend returns JWT to frontend
9. User is logged in! ✨

---

## ✅ **Verification Checklist**

- [x] Frontend has NO Supabase imports
- [x] Frontend `.env.local` has ONLY API_URL
- [x] Deleted `frontend/src/lib/supabase.ts`
- [x] All auth flows go through backend
- [x] Google OAuth works through backend
- [x] Backend has OAuth endpoints
- [x] Clean separation maintained

---

## 📚 **Summary**

**Before:** Mixed architecture with frontend calling both backend AND Supabase

**After:** Pure 3-tier architecture:
- **Presentation Layer:** Frontend (Next.js)
- **Application Layer:** Backend (FastAPI)
- **Data Layer:** Supabase (PostgreSQL + Auth)

**Result:** Professional, maintainable, scalable architecture! 🎉
