# Fix Email Verification - Setup Guide

## Problem
After signup, users see "Account created! Check your email to confirm, then sign in to complete your profile." instead of being redirected to `/complete-profile`.

## Root Cause
When Supabase's email verification is **enabled**:
- Signup creates an unconfirmed auth user
- `sign_up()` returns `session = None` (no tokens)
- Frontend cannot redirect to `/complete-profile` without a valid session

When email verification is **disabled**:
- Signup immediately creates a confirmed auth user
- `sign_up()` returns `session` with access token
- Backend sets HttpOnly cookies
- Frontend detects `session_created: true` in response
- Frontend redirects to `/complete-profile` ✓

## Solution: Disable Email Confirmation in Supabase

### Step 1: Access Supabase Dashboard
1. Go to https://supabase.com/dashboard
2. Select your WasteVision project

### Step 2: Disable Email Confirmation
1. Navigate to **Authentication** in the left sidebar
2. Click **Providers**
3. Find **Email** provider
4. Click to expand it
5. Look for the **"Confirm email"** toggle
   - The label says: "Users will need to confirm their email address before signing in for the first time"
6. Toggle it **OFF**
7. Click **Save**

### Step 3: Restart & Test
```bash
npm run dev
```

Then test the signup flow:
1. Enter email + password
2. Should redirect to `/complete-profile` ✓
3. Should see toast: "Account created successfully! Complete your profile to get started."
4. Complete profile fields
5. Should redirect to `/map` (user) or `/submit` (reporter)

## Code Changes

### Backend (`backend/app/routers/auth.py`)
**Added `session_created` flag to response:**
```python
return {
    "success": True,
    "session_created": session is not None,  # Frontend uses this
    "user": { ... }
}
```

**Why:** Frontend needs to know if cookies were set by backend. If `session_created=false`, email verification is required.

### Frontend (`frontend/src/app/auth/signup/page.tsx`)
**Checks the `session_created` flag:**
```typescript
const data = await response.json();

if (data.session_created) {
  // Session exists → authenticated → redirect to profile
  router.replace('/complete-profile');
} else {
  // No session → email verification required
  setSuccess('Account created! Check your email to confirm...');
}
```

### Frontend (`frontend/src/app/complete-profile/page.tsx`)
**Added success toast on first load:**
```typescript
// Show account created toast only on first load
useEffect(() => {
  const hasShownToast = sessionStorage.getItem('accountCreatedToastShown');
  if (!hasShownToast && !isLoading && user && !user.profile_complete) {
    setShowAccountCreatedToast(true);
    sessionStorage.setItem('accountCreatedToastShown', 'true');
  }
}, [isLoading, user]);
```

This ensures the "Account created successfully!" message shows exactly once.

## Testing Checklist

- [ ] Email confirmation is OFF in Supabase dashboard
- [ ] Backend restarted
- [ ] Sign up with email/password
- [ ] Redirected to `/complete-profile` ✓
- [ ] Toast shows "Account created successfully!" ✓
- [ ] Fill in profile (role, name, etc.)
- [ ] Click "Complete Setup"
- [ ] Redirected to appropriate dashboard (/map or /submit) ✓

## Files Modified

**Backend:**
- `backend/app/routers/auth.py` - Added `session_created` flag

**Frontend:**
- `frontend/src/app/auth/signup/page.tsx` - Check `session_created` before redirect
- `frontend/src/app/complete-profile/page.tsx` - Added success toast
- `frontend/src/components/Toast.tsx` - New notification component
- `frontend/src/components/Toast.module.css` - Toast styling

## What if Email Verification is Still ON?

The app now handles both cases gracefully:
- **Email verification OFF** → Instant redirect to profile completion
- **Email verification ON** → Shows "Check your email to confirm" message
- User can then verify email and come back to sign in (which will redirect to profile if incomplete)

This gives you flexibility later if you want to enable email verification for security.
