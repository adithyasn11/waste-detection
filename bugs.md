# Authentication & Login Bugs Report

Generated: 2026-04-07

This document identifies bugs and issues in the login/signup/session handling implementation.

---

## 🔴 Critical Bugs

### BUG-001: Login Missing CSRF Validation
**Location:** `backend/app/routers/auth.py` line 315
**Status:** ⚪ NOT A BUG
**Analysis:** Login is a pre-authentication endpoint - user doesn't have a CSRF token yet. CSRF attacks on login forms are not effective because the attacker cannot benefit from logging the victim into the attacker's account. Standard practice is to skip CSRF on login.

### BUG-002: Signup Missing CSRF Validation  
**Location:** `backend/app/routers/auth.py` line 237
**Status:** ⚪ NOT A BUG
**Analysis:** Same as login - pre-auth endpoint where CSRF protection is not applicable.

### BUG-003: Google Provision Missing CSRF Validation
**Location:** `backend/app/routers/auth.py` line 490
**Status:** ⚪ NOT A BUG
**Analysis:** Protected by OAuth token verification - the endpoint validates the access token matches the user_id, which is stronger than CSRF.

---

## 🟡 Medium Severity Bugs

### BUG-004: Signup Response Missing User Fields
**Location:** `backend/app/routers/auth.py` lines 305-311
**Status:** ✅ FIXED
**Fix Applied:** Added `trust_tier`, `trust_points`, `reporter_verified`, `verification_requested` to signup response.

### BUG-005: Logout Uses Wrong Supabase Method
**Location:** `backend/app/routers/auth.py` line 394
**Status:** ✅ FIXED
**Fix Applied:** Simplified to use `supabase.auth.sign_out()` which handles current session properly.

### BUG-006: Signup Allows Direct Admin Role Creation
**Location:** `backend/app/routers/auth.py` lines 255-257
**Status:** ✅ FIXED
**Fix Applied:** Changed `allowed_roles` from `{"user", "reporter", "admin"}` to `{"user", "reporter"}`.

### BUG-007: Complete Profile Doesn't Require CSRF
**Location:** `backend/app/routers/auth.py` line 586
**Status:** ✅ FIXED
**Fix Applied:** Added `dependencies=[Depends(validate_csrf)]` to endpoint.

---

## 🟢 Low Severity / UX Issues

### BUG-008: Login Page Doesn't Clear Error on Input Change
**Location:** `frontend/src/app/auth/login/page.tsx`
**Issue:** Error banner persists even after user starts typing a correction.
**Impact:** Poor UX - error stays visible while user fixes the issue.
**Fix:** Add `onChange` handlers that clear error state.

### BUG-009: Complete-Profile Missing reporter_verified Check
**Location:** `frontend/src/app/complete-profile/page.tsx` line 44
**Status:** ✅ FIXED
**Issue:** Only checked `verification_requested` without checking `!reporter_verified`.
**Fix Applied:** Changed to `user.verification_requested && !user.reporter_verified`.

### BUG-010: Signup Hardcodes 'user' Role
**Location:** `frontend/src/app/auth/signup/page.tsx` line 53
**Issue:** Signup always passes `role: 'user'` regardless of user intent.
```javascript
await signup(email, password, 'user');
```
**Impact:** Users cannot sign up directly as reporters - must change in complete-profile.
**Note:** This may be intentional design (role selection in complete-profile step).

### BUG-011: Google Login Doesn't Reset Loading State on Redirect
**Location:** `frontend/src/app/auth/login/page.tsx` lines 48-57
**Issue:** `setGoogleLoading(false)` is only called in catch block, not on success.
```javascript
try {
    await loginWithGoogle();
    // Missing: setGoogleLoading(false) - but user redirects anyway
} catch (err) {
    setGoogleLoading(false);
}
```
**Impact:** Minor - user redirects to Google so it doesn't matter.
**Note:** Could be intentional since redirect happens.

### BUG-012: Forgot Password Success State Prevents Retry
**Location:** `frontend/src/app/auth/forgot-password/page.tsx`
**Issue:** Once email is "sent", user cannot try again with a different email without navigating away.
**Impact:** Minor UX - user must refresh or navigate to try another email.
**Fix:** Add "Try another email" link that resets `sent` state.

### BUG-012: Callback Page Relies on hasInitialized.current Without Cleanup
**Location:** `frontend/src/app/auth/callback/page.tsx` lines 133-136
**Issue:** The `hasInitialized.current = false` in handleManualRetry could cause issues.
```javascript
const handleManualRetry = useCallback(() => {
    setError('');
    hasInitialized.current = false;  // Reset without cleanup
    window.location.reload();
}, []);
```
**Impact:** Minor - reload happens immediately so it doesn't matter.

---

## 🔵 Inconsistencies

### INCONSISTENCY-001: Login vs Signup Response Format
**Login response:**
```json
{
  "success": true,
  "user": {
    "id", "email", "role", "full_name",
    "trust_tier", "trust_points", "profile_complete",
    "reporter_verified", "verification_requested"
  }
}
```
**Signup response:**
```json
{
  "success": true,
  "session_created": boolean,
  "user": {
    "id", "email", "role", "full_name", "profile_complete"
    // MISSING: trust_tier, trust_points, reporter_verified, verification_requested
  }
}
```

### INCONSISTENCY-002: Different Redirect Logic Locations
- Login page: redirects in `handleLogin()` after login
- Signup page: always redirects to `/complete-profile`
- Callback page: redirects in `finalize()` based on role/profile state
- Middleware (proxy.ts): redirects based on cookies

**Impact:** Duplicate redirect logic that could get out of sync.
**Suggestion:** Centralize post-auth redirect logic.

### INCONSISTENCY-003: Profile Complete Check Varies
- Login page checks: `user.verification_requested && !user.reporter_verified`
- Pending-verification page checks: `user.role === 'reporter' && !user.reporter_verified`
- Callback page checks: `role === 'reporter' && verificationRequested && !reporterVerified`

**Suggestion:** Standardize the pending reporter check across all locations.

---

## ⚠️ Security Recommendations

### SEC-001: Add Rate Limiting Headers to Response
Currently rate limits are enforced but not communicated to the client. Add `X-RateLimit-*` headers.

### SEC-002: Log Failed Login Attempts with IP
Currently logs `Login failed for {email}` but should include IP for security monitoring.

### SEC-003: Consider Refresh Token Rotation
Current refresh token has 7-day lifetime without rotation. Consider rotating on each refresh.

### SEC-004: Password Reset Token Expiry
Ensure Supabase password reset tokens have reasonable expiry (default 1 hour is good).

---

## 📋 Summary

| Severity | Count |
|----------|-------|
| 🔴 Critical | 3 |
| 🟡 Medium | 4 |
| 🟢 Low | 5 |
| 🔵 Inconsistencies | 3 |
| ⚠️ Recommendations | 4 |

**Priority Fixes:**
1. Add CSRF to login/signup endpoints
2. Fix admin role in allowed signup roles
3. Standardize signup response format
4. Fix logout Supabase API call
