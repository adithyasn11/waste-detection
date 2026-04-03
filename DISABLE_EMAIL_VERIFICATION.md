# How to Disable Email Verification in Supabase

## Steps to Configure Supabase

To allow users to register and log in immediately without email confirmation, follow these steps:

### 1. Go to Your Supabase Dashboard

Navigate to: https://app.supabase.com/project/YOUR_PROJECT_ID

### 2. Disable Email Confirmation

1. Click on **Authentication** in the left sidebar
2. Click on **Providers**
3. Click on **Email** (Email Auth provider)
4. Scroll down to find **"Confirm email"** setting
5. **Toggle OFF** the "Confirm email" switch
6. Click **Save** at the bottom

### 3. Optional: Configure Redirect URLs

While you're in the Authentication settings:

1. Go to **Authentication** → **URL Configuration**
2. Add your redirect URLs:
   - `http://localhost:3000/auth/callback` (for local development)
   - `https://yourdomain.com/auth/callback` (for production)

### 4. Test the Registration Flow

1. Clear your browser's localStorage and cookies
2. Go to http://localhost:3000/auth/signup
3. Create a new account
4. You should be **immediately redirected to `/map`** (the main dashboard)
5. No email confirmation required!

---

## What Changed in the Code

The following files were updated to redirect users directly to the dashboard:

### 1. `frontend/src/app/auth/signup/page.tsx`
- Changed redirect to go to `/complete-profile` for new users
- Users set up their profile (choose role, add details)
- After profile completion, they're redirected to the appropriate dashboard

### 2. `frontend/src/app/auth/callback/page.tsx`
- Google OAuth users check `profile_complete` field
- If `profile_complete = false` → redirect to `/complete-profile`
- If `profile_complete = true` → redirect to dashboard based on role

### 3. `backend/app/routers/auth.py`
- Signup endpoint now sets `profile_complete: False` for new users
- Returns `profile_complete` in the response so frontend knows where to redirect

---

## Role Assignment

- **New users** are assigned the `user` role by default
- Users can change their role later in profile settings (if you enable that feature)
- Admins can also change user roles from the admin panel

---

## Reverting This Change

If you want to **re-enable** email verification later:

1. Go to Supabase Dashboard → **Authentication** → **Providers** → **Email**
2. **Toggle ON** the "Confirm email" setting
3. The code already handles both scenarios (with/without email confirmation)
4. When email confirmation is enabled, users will see: *"Check your email to confirm"*

---

## Important Notes

- **Supabase email confirmation is disabled at the project level**, not in code
- The backend (`backend/app/routers/auth.py`) doesn't need any changes
- The frontend code (`AuthContext.tsx`) already handles both cases automatically
- When `access_token` is returned in signup response → user is logged in immediately
- When `access_token` is `null` → user needs to verify email first

---

## Current User Flow (After Changes)

```
User visits /auth/signup
  ↓
Fills out registration form
  ↓
Clicks "Create Account"
  ↓
Backend creates user in Supabase Auth
  ↓
Backend inserts row in users table (role: 'user', profile_complete: false)
  ↓
[SINCE EMAIL CONFIRMATION IS DISABLED]
  ↓
Supabase returns access_token + session immediately
  ↓
Frontend stores tokens in localStorage
  ↓
User is redirected to /complete-profile
  ↓
User chooses role (User/Reporter) and fills profile details
  ↓
Backend updates profile_complete = true
  ↓
User is redirected to appropriate dashboard:
  - Reporter → /submit
  - User → /map
  - Admin → /admin
  ↓
Done! 🎉
```

---

## Troubleshooting

### Issue: Still seeing "Check your email" message
**Solution:** Email confirmation is still enabled in Supabase. Follow steps 1-2 above.

### Issue: Users redirected to /complete-profile
**Solution:** The code changes weren't applied. Make sure you've pulled the latest changes and restarted the dev server (`npm run dev`).

### Issue: "Invalid token" error after signup
**Solution:** Clear localStorage and cookies, then try again. Old sessions may be cached.

---

**That's it!** Users can now register and start using the app immediately. 🚀
