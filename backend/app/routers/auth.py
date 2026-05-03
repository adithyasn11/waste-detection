from fastapi import APIRouter, HTTPException, Depends, Security, Request, Response, UploadFile, File, Form
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, field_validator
from typing import Literal, Optional
from app.supabase_client import supabase, supabase_admin
from app.middleware.auth import validate_csrf, verify_jwt_token
from app.services import storage_service
from slowapi import Limiter
from slowapi.util import get_remote_address
import logging
import re
import os
import secrets
import jwt as pyjwt

logger = logging.getLogger(__name__)

SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET")


def _decode_jwt_local(token: str) -> dict:
    """
    Verify and decode a Supabase JWT locally using the JWT secret.
    Returns the payload dict with keys: sub (user id), email, exp, etc.
    Raises HTTPException 401 if invalid/expired.
    """
    if not SUPABASE_JWT_SECRET:
        raise RuntimeError("SUPABASE_JWT_SECRET not set — cannot verify token locally")
    try:
        payload = pyjwt.decode(
            token,
            SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        return payload
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except pyjwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")


def _get_user_id_email_from_token(token: str) -> tuple[str, str]:
    """
    Extract user id (sub) and email from token without a network call.
    Falls back to supabase.auth.get_user() if JWT secret is not configured.
    """
    if SUPABASE_JWT_SECRET:
        payload = _decode_jwt_local(token)
        user_id = payload.get("sub")
        email = payload.get("email", "")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token: missing sub")
        return user_id, email
    else:
        # Fallback: network call (requires internet connectivity to Supabase)
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")
        return user_resp.user.id, user_resp.user.email or ""

router = APIRouter(prefix="/auth", tags=["Auth"])
_security = HTTPBearer(auto_error=False)  # auto_error=False to allow cookie fallback

# Cookie settings
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
ACCESS_TOKEN_MAX_AGE = 3600  # 1 hour
REFRESH_TOKEN_MAX_AGE = 604800  # 7 days


def set_auth_cookies(response: Response, access_token: str, refresh_token: str):
    """Set HttpOnly cookies for access and refresh tokens."""
    response.set_cookie(
        key="wv_access_token",
        value=access_token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=ACCESS_TOKEN_MAX_AGE,
        path="/"
    )
    # Only set refresh token cookie when we actually have one — setting an
    # empty string would break future refresh attempts.
    if refresh_token:
        response.set_cookie(
            key="wv_refresh_token",
            value=refresh_token,
            httponly=True,
            secure=COOKIE_SECURE,
            samesite="lax",
            max_age=REFRESH_TOKEN_MAX_AGE,
            path="/"
        )


def set_profile_complete_cookie(response: Response, profile_complete: bool):
    """Set a readable cookie so Next.js middleware can gate incomplete-profile users."""
    response.set_cookie(
        key="wv_profile_complete",
        value="1" if profile_complete else "0",
        httponly=False,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=ACCESS_TOKEN_MAX_AGE,
        path="/"
    )


def set_role_cookie(
    response: Response,
    role: str,
    reporter_verified: bool,
    verification_requested: bool,
    verification_revoked: bool = False,
):
    """
    Set a readable (non-HttpOnly) cookie that the Next.js middleware can inspect.
    Values:
      pending_reporter  — submitted for review, not yet approved
      revoked_reporter  — verification was explicitly revoked by admin
      reporter          — verified reporter
      user / admin      — other roles
    """
    if role == "reporter" and not reporter_verified:
        value = "revoked_reporter" if verification_revoked else ("pending_reporter" if verification_requested else "pending_reporter")
    else:
        value = role
    response.set_cookie(
        key="wv_role",
        value=value,
        httponly=False,  # Must be readable by Next.js middleware (Edge runtime)
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=ACCESS_TOKEN_MAX_AGE,
        path="/"
    )


def set_suspended_cookie(response: Response):
    """Set a readable cookie so proxy.ts can lock suspended users to /suspended."""
    response.set_cookie(
        key="wv_suspended",
        value="1",
        httponly=False,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=ACCESS_TOKEN_MAX_AGE,
        path="/",
    )


def clear_auth_cookies(response: Response):
    """Clear auth cookies on logout."""
    response.delete_cookie(key="wv_access_token", path="/")
    response.delete_cookie(key="wv_refresh_token", path="/")
    response.delete_cookie(key="wv_csrf_token", path="/")
    response.delete_cookie(key="wv_role", path="/")
    response.delete_cookie(key="wv_profile_complete", path="/")
    response.delete_cookie(key="wv_suspended", path="/")


def set_csrf_cookie(response: Response):
    """Set a CSRF token cookie (readable by JavaScript for header inclusion)."""
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        key="wv_csrf_token",
        value=csrf_token,
        httponly=False,  # Must be readable by JavaScript
        secure=COOKIE_SECURE,
        samesite="lax",   # lax so the cookie survives OAuth redirects and page navigations
        max_age=86400,     # 24 hours — longer than access token so it stays fresh
        path="/"
    )


@router.get("/csrf")
async def refresh_csrf(
    response: Response,
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(_security),
):
    """
    Issue (or re-issue) a CSRF cookie for the authenticated user.
    Frontend calls this on page mount to ensure the CSRF token is always fresh,
    handling the case where the 1-hour CSRF cookie has expired while the session
    is still alive (access token gets refreshed, CSRF does not).
    """
    # Verify the user is authenticated before issuing a CSRF token
    await verify_jwt_token(request, credentials)
    set_csrf_cookie(response)
    return {"status": "ok"}

# Rate limiter - will use the one attached to app.state
limiter = Limiter(key_func=get_remote_address)


# ── Password Validation ───────────────────────────────────────────────────────

def validate_password_strength(password: str) -> tuple[bool, str]:
    """
    Validate password meets security requirements:
    - Minimum 8 characters
    - At least 1 uppercase letter
    - At least 1 lowercase letter  
    - At least 1 digit
    - At least 1 special character
    Returns (is_valid, error_message)
    """
    if len(password) < 8:
        return False, "Password must be at least 8 characters long"
    if not re.search(r'[A-Z]', password):
        return False, "Password must contain at least one uppercase letter"
    if not re.search(r'[a-z]', password):
        return False, "Password must contain at least one lowercase letter"
    if not re.search(r'\d', password):
        return False, "Password must contain at least one digit"
    if not re.search(r'[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;\'`~]', password):
        return False, "Password must contain at least one special character (!@#$%^&*etc.)"
    return True, ""


# ── Shared dependency ─────────────────────────────────────────────────────────

def _extract_token_from_request(request: Request, credentials: Optional[HTTPAuthorizationCredentials]) -> str:
    """
    Extract JWT token from HttpOnly cookie (preferred) or Authorization header (fallback).
    Returns the token string or raises HTTPException if none found.
    """
    # First, check HttpOnly cookie
    token = request.cookies.get("wv_access_token")
    if token:
        return token
    
    # Fall back to Authorization header for backward compatibility
    if credentials and credentials.credentials:
        return credentials.credentials
    
    raise HTTPException(status_code=401, detail="Authentication required")


async def _get_verified_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(_security)
) -> dict:
    """Internal dependency — validates JWT and returns {id, email, role}."""
    token = _extract_token_from_request(request, credentials)

    try:
        user_id, email = _get_user_id_email_from_token(token)

        # Try to fetch user row, but handle case where it doesn't exist yet
        try:
            row_resp = supabase_admin.table("users").select("role, is_suspended").eq("id", user_id).execute()
            row = row_resp.data[0] if row_resp.data and len(row_resp.data) > 0 else {}
        except Exception:
            # If user row doesn't exist, create it with defaults
            try:
                supabase_admin.table("users").insert({
                    "id": user_id,
                    "email": email,
                    "role": "user",
                    "is_suspended": False,
                    "trust_tier": "bronze",
                    "trust_points": 0,
                    "profile_complete": False,
                }).execute()
                row = {"role": "user", "is_suspended": False}
            except Exception:
                row = {"role": "user", "is_suspended": False}

        if row.get("is_suspended"):
            raise HTTPException(status_code=403, detail="Account suspended")

        return {"id": user_id, "email": email, "role": row.get("role", "user")}
    except HTTPException:
        raise
    except Exception as e:
        # Log full error server-side, return generic message to client
        logger.error(f"Authentication failed for token verification: {str(e)}")
        raise HTTPException(status_code=401, detail="Authentication failed")


# ── Request schemas ───────────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    email: EmailStr
    password: str
    role: str = "user"
    full_name: Optional[str] = ""  # Optional, will be set in complete-profile
    
    @field_validator('password')
    @classmethod
    def validate_password(cls, v: str) -> str:
        is_valid, error_msg = validate_password_strength(v)
        if not is_valid:
            raise ValueError(error_msg)
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class RefreshRequestBody(BaseModel):
    """Optional body for refresh - kept for backward compatibility."""
    refresh_token: Optional[str] = None


class LogoutRequest(BaseModel):
    access_token: Optional[str] = None


class CompleteProfileRequest(BaseModel):
    role: Literal["user", "reporter"]
    full_name: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    avatar_url: Optional[str] = None
    # Reporter-specific
    organisation: Optional[str] = None
    phone: Optional[str] = None
    id_number: Optional[str] = None
    id_image_url: Optional[str] = None

    @field_validator("full_name", "bio", "location", "organisation")
    @classmethod
    def sanitize_strings(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and len(v) > 500:
            raise ValueError("Field must be 500 characters or fewer")
        return v


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/signup")
@limiter.limit("3/minute")
async def signup(request: Request, response: Response, body: SignupRequest):
    """
    Create a new Supabase Auth user, then insert a row in the users table.
    Sets auth tokens as HttpOnly cookies and returns user info (no tokens in body).
    Rate limited: 3 requests per minute per IP.
    
    NOTE: If Supabase has "Confirm email" enabled in Auth Settings, signup() returns
    auth_resp.session = None, so no cookies are set. User must verify email first.
    To disable email verification:
    1. Go to Supabase Dashboard > Project > Authentication > Providers > Email
    2. Toggle OFF "Confirm email" under "Email Confirmations"
    3. Redeploy or restart backend
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Admin role cannot be self-assigned via signup (security)
    allowed_roles = {"user", "reporter"}
    if body.role not in allowed_roles:
        raise HTTPException(status_code=400, detail="Role must be 'user' or 'reporter'")

    try:
        # Try to sign up with autoConfirm if available
        auth_resp = supabase.auth.sign_up({
            "email": body.email,
            "password": body.password,
            "options": {"data": {"role": body.role}}  # Store role in user metadata
        })
    except Exception as e:
        logger.error(f"Signup failed for {body.email}: {str(e)}")
        raise HTTPException(status_code=400, detail="Signup failed. Please check your details and try again.")

    if not auth_resp.user:
        raise HTTPException(status_code=400, detail="Signup failed: no user returned")

    auth_user = auth_resp.user

    session = auth_resp.session
    logger.info(f"Signup for {body.email}: session_exists={session is not None}, user_id={auth_user.id}")
    
    # Insert row in users table (upsert to handle race with DB trigger)
    try:
        supabase_admin.table("users").upsert({
            "id": auth_user.id,
            "email": body.email,
            "role": body.role,
            "full_name": body.full_name or "",
            "is_suspended": False,
            "trust_tier": "bronze",
            "trust_points": 0,
            "profile_complete": False,  # New users must complete profile
        }).execute()
    except Exception:
        pass  # Row may already exist via DB trigger

    session = auth_resp.session
    
    # Set HttpOnly cookies if session exists
    if session:
        set_auth_cookies(response, session.access_token, session.refresh_token)
        set_csrf_cookie(response)
        # Set role cookie for consistency with login (new users are never pending reporters)
        set_role_cookie(response, role=body.role, reporter_verified=False, verification_requested=False)
        set_profile_complete_cookie(response, profile_complete=False)  # New users always start incomplete
    
    return {
        "success": True,
        "session_created": session is not None,  # Frontend uses this to determine redirect
        "user": {
            "id": auth_user.id,
            "email": auth_user.email,
            "role": body.role,
            "full_name": body.full_name or "",
            "profile_complete": False,  # Frontend uses this to redirect to /complete-profile
            "trust_tier": "bronze",
            "trust_points": 0,
            "reporter_verified": False,
            "verification_requested": False,
            "avatar_url": "",
            "bio": "",
            "location": "",
            "organisation": "",
            "phone": "",
        },
    }


@router.post("/login")
@limiter.limit("5/minute")
async def login(request: Request, response: Response, body: LoginRequest):
    """
    Authenticate with email + password via Supabase Auth.
    Fetches role and suspension status from users table.
    Sets auth tokens as HttpOnly cookies and returns user info (no tokens in body).
    Rate limited: 5 requests per minute per IP.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        auth_resp = supabase.auth.sign_in_with_password({
            "email": body.email,
            "password": body.password,
        })
    except Exception as e:
        logger.warning(f"Login failed for {body.email}: {str(e)}")
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not auth_resp.user or not auth_resp.session:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    auth_user = auth_resp.user

    # Fetch role and profile from users table
    try:
        row_resp = supabase_admin.table("users").select("role, is_suspended, full_name, trust_tier, trust_points, profile_complete, reporter_verified, verification_requested, verification_revoked, avatar_url, bio, location, organisation, phone").eq("id", auth_user.id).execute()
        row = row_resp.data[0] if row_resp.data and len(row_resp.data) > 0 else {}
    except Exception:
        row = {}

    is_suspended = row.get("is_suspended", False)

    set_auth_cookies(response, auth_resp.session.access_token, auth_resp.session.refresh_token)
    set_csrf_cookie(response)

    if is_suspended:
        set_suspended_cookie(response)
    else:
        response.delete_cookie(key="wv_suspended", path="/")
        set_role_cookie(
            response,
            role=row.get("role", "user"),
            reporter_verified=row.get("reporter_verified", False),
            verification_requested=row.get("verification_requested", False),
            verification_revoked=row.get("verification_revoked", False),
        )
        set_profile_complete_cookie(response, profile_complete=row.get("profile_complete", False))

    return {
        "success": True,
        "user": {
            "id": auth_user.id,
            "email": auth_user.email,
            "role": row.get("role", "user"),
            "is_suspended": is_suspended,
            "full_name": row.get("full_name", ""),
            "trust_tier": row.get("trust_tier", "bronze"),
            "trust_points": row.get("trust_points", 0),
            "profile_complete": row.get("profile_complete", False),
            "reporter_verified": row.get("reporter_verified", False),
            "verification_requested": row.get("verification_requested", False),
            "verification_revoked": row.get("verification_revoked", False),
            "avatar_url": row.get("avatar_url", ""),
            "bio": row.get("bio", ""),
            "location": row.get("location", ""),
            "organisation": row.get("organisation", ""),
            "phone": row.get("phone", ""),
        },
    }


@router.post("/logout")
@limiter.limit("10/minute")
async def logout(request: Request, response: Response, body: LogoutRequest = None):
    """
    Signs out the current session via Supabase Auth and clears auth cookies.
    Accepts optional { access_token } body to revoke a specific session.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Get token from cookie or body for server-side logout
    token = request.cookies.get("wv_access_token")
    if body and body.access_token:
        token = body.access_token

    try:
        # Sign out the current session - Supabase client handles token
        supabase.auth.sign_out()
    except Exception:
        pass  # Best-effort

    # Clear HttpOnly cookies
    clear_auth_cookies(response)

    return {"success": True}


@router.post("/forgot-password")
@limiter.limit("2/minute")
async def forgot_password(request: Request, body: ForgotPasswordRequest):
    """
    Triggers Supabase password reset email.
    Rate limited: 2 requests per minute per IP.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        supabase.auth.reset_password_email(body.email)
    except Exception as e:
        # Log error but don't reveal if email exists
        logger.warning(f"Password reset request failed for {body.email}: {str(e)}")

    # Always return success to prevent email enumeration
    return {"status": "reset_email_sent", "message": "If that email exists, a reset link has been sent."}


@router.post("/refresh")
@limiter.limit("10/minute")
async def refresh_token(request: Request, response: Response, body: RefreshRequestBody = None):
    """
    Exchange a refresh_token for a new access_token + refresh_token pair.
    Reads refresh_token from HttpOnly cookie (preferred) or request body (backward compat).
    Sets new tokens as HttpOnly cookies and refreshes role cookie.
    Rate limited: 10 requests per minute per IP.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Get refresh token from cookie first, then fall back to body
    refresh_tok = request.cookies.get("wv_refresh_token")
    if not refresh_tok and body and body.refresh_token:
        refresh_tok = body.refresh_token
    
    if not refresh_tok:
        raise HTTPException(status_code=401, detail="No refresh token provided")

    try:
        session_resp = supabase.auth.refresh_session(refresh_tok)
    except Exception as e:
        err_str = str(e)
        # "Already Used" is expected when the Supabase JS client has already rotated
        # the refresh token (stored in localStorage) but the HttpOnly cookie still holds
        # the previous token. The frontend will fall back to the Supabase JS client.
        if "Already Used" in err_str or "already used" in err_str.lower():
            logger.debug(f"Refresh token already rotated (cookie stale, JS client will recover): {err_str}")
        else:
            logger.warning(f"Token refresh failed: {err_str}")
        raise HTTPException(status_code=401, detail="Token refresh failed")

    if not session_resp or not session_resp.session:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    session = session_resp.session
    
    # Set new HttpOnly cookies
    set_auth_cookies(response, session.access_token, session.refresh_token)
    set_csrf_cookie(response)
    
    # Refresh role cookie to pick up any role changes (e.g., admin verified reporter)
    try:
        user_id = session.user.id if session.user else None
        if user_id:
            row_resp = supabase_admin.table("users").select(
                "role, reporter_verified, verification_requested, profile_complete"
            ).eq("id", user_id).single().execute()
            if row_resp.data:
                set_role_cookie(
                    response,
                    role=row_resp.data.get("role", "user"),
                    reporter_verified=row_resp.data.get("reporter_verified", False),
                    verification_requested=row_resp.data.get("verification_requested", False),
                )
                set_profile_complete_cookie(response, profile_complete=row_resp.data.get("profile_complete", False))
    except Exception:
        pass  # Best effort - don't fail refresh if role lookup fails
    
    return {"success": True}


class GoogleProvisionRequest(BaseModel):
    """Google provision request - tokens passed from frontend's Supabase client."""
    access_token: str
    refresh_token: Optional[str] = None  # Optional - frontend may not have it in edge cases
    user_id: str
    email: str
    full_name: Optional[str] = ""


@router.post("/google/provision")
@limiter.limit("10/minute")
async def google_provision(request: Request, response: Response, body: GoogleProvisionRequest):
    """
    Called by the frontend after it has completed the PKCE OAuth exchange
    via the Supabase JS client.

    Handles two cases:
    1. User is signing in for the first time with Google → create new user row
    2. User already registered with email/password, now signing in with Google
       using the same email → link to existing account (use existing user's ID)

    This prevents duplicate accounts when a user registers with email/password
    and later tries to sign in with Google using the same email address.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Verify the token is legitimate (local decode, no network call)
    try:
        token_user_id, _ = _get_user_id_email_from_token(body.access_token)
        if token_user_id != body.user_id:
            raise HTTPException(status_code=401, detail="Token/user mismatch")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Token verification failed: {str(e)}")

    # Check if a user with this email already exists in the users table
    existing_user_id = None
    try:
        existing_resp = supabase_admin.table("users").select("id").eq("email", body.email).execute()
        if existing_resp.data and len(existing_resp.data) > 0:
            existing_user_id = existing_resp.data[0]["id"]
            logger.info(f"Found existing user with email {body.email}: {existing_user_id}")
    except Exception as e:
        logger.warning(f"Error checking for existing user by email: {e}")

    # Decide which user ID to use
    user_id_to_use = existing_user_id if existing_user_id else body.user_id

    # Only insert a new row if the user doesn't already exist — preserves existing role/trust
    if not existing_user_id:
        try:
            supabase_admin.table("users").upsert({
                "id": user_id_to_use,
                "email": body.email,
                "role": "user",
                "full_name": body.full_name or "",
                "is_suspended": False,
                "trust_tier": "bronze",
                "trust_points": 0,
                "profile_complete": False,
            }, on_conflict="id").execute()
        except Exception as e:
            logger.warning(f"User provision warning: {e}")

    try:
        row_resp = supabase_admin.table("users").select("role, full_name, trust_tier, trust_points, is_suspended, profile_complete, reporter_verified, verification_requested, verification_revoked, avatar_url, bio, location, organisation, phone").eq("id", user_id_to_use).single().execute()
        row = row_resp.data or {}
    except Exception:
        row = {}

    is_suspended = row.get("is_suspended", False)

    # Always set auth cookies so the user has a valid session (suspended or not)
    set_auth_cookies(response, body.access_token, body.refresh_token or "")
    set_csrf_cookie(response)

    if is_suspended:
        # Set the suspended gate cookie — proxy.ts will lock routing to /suspended.
        # We return 200 so the frontend can store the user object and show a proper
        # "Account Suspended" page without a logout loop.
        set_suspended_cookie(response)
    else:
        response.delete_cookie(key="wv_suspended", path="/")
        set_role_cookie(
            response,
            role=row.get("role", "user"),
            reporter_verified=row.get("reporter_verified", False),
            verification_requested=row.get("verification_requested", False),
            verification_revoked=row.get("verification_revoked", False),
        )
        set_profile_complete_cookie(response, profile_complete=row.get("profile_complete", False))

    return {
        "success": True,
        "user": {
            "id": user_id_to_use,
            "email": body.email,
            "role": row.get("role", "user"),
            "is_suspended": is_suspended,
            "full_name": row.get("full_name", body.full_name or ""),
            "trust_tier": row.get("trust_tier", "bronze"),
            "trust_points": row.get("trust_points", 0),
            "profile_complete": row.get("profile_complete", False),
            "reporter_verified": row.get("reporter_verified", False),
            "verification_requested": row.get("verification_requested", False),
            "verification_revoked": row.get("verification_revoked", False),
            "avatar_url": row.get("avatar_url", ""),
            "bio": row.get("bio", ""),
            "location": row.get("location", ""),
            "organisation": row.get("organisation", ""),
            "phone": row.get("phone", ""),
        },
    }


@router.post("/complete-profile", dependencies=[Depends(validate_csrf)])
@limiter.limit("5/minute")
async def complete_profile(
    request: Request,
    response: Response,
    body: CompleteProfileRequest,
    user: dict = Depends(_get_verified_user),
):
    """
    Called once after first login to set role, display name, and other profile fields.
    Accepts JSON body. Files should be uploaded directly to S3 first by the client.
    Sets profile_complete = True (users) or keeps False (reporters until admin verifies).
    """
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    is_reporter = body.role == "reporter"
    user_id = user["id"]
    print("DEBUG body received:", body.dict())
    
    # ── Build DB update ────────────────────────────────────────────────────────
    update_data: dict = {
        "role": body.role,
        "profile_complete": not is_reporter,
    }
    if is_reporter:
        update_data["verification_requested"] = True
        update_data["reporter_verified"] = False
    
    if body.full_name is not None:
        update_data["full_name"] = body.full_name[:500]
    if body.bio is not None:
        update_data["bio"] = body.bio[:500]
    if body.location is not None:
        update_data["location"] = body.location[:500]
    if body.organisation is not None and is_reporter:
        update_data["organisation"] = body.organisation[:500]
    if body.phone is not None and is_reporter:
        update_data["phone"] = body.phone[:50]
    if body.avatar_url is not None:
        update_data["avatar_url"] = body.avatar_url
    if is_reporter:
        if body.id_number is not None:
            update_data["id_number"] = body.id_number[:100]
        if body.id_image_url is not None:
            update_data["id_image_url"] = body.id_image_url

    try:
        supabase_admin.table("users").update(update_data).eq("id", user_id).execute()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profile update failed: {str(e)}")

    set_role_cookie(response, role=body.role, reporter_verified=False, verification_requested=is_reporter)
    set_profile_complete_cookie(response, profile_complete=not is_reporter)

    return {
        "status": "ok",
        "role": body.role,
        "profile_complete": not is_reporter,
        "verification_requested": is_reporter,
        "reporter_verified": False,
    }


@router.get("/me")
async def get_me(response: Response, user: dict = Depends(_get_verified_user)):
    """
    Returns the currently authenticated user's profile.
    Requires Authorization: Bearer <token> header.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        row_resp = supabase_admin.table("users").select("*").eq("id", user["id"]).single().execute()
        row = row_resp.data or {}
    except Exception:
        row = {}

    role = user.get("role", row.get("role", "user"))
    # profile_complete: True once the user has visited /complete-profile and set their role
    profile_complete = row.get("profile_complete", False)

    # Refresh the readable cookies so middleware stays in sync
    # (e.g. when admin verifies a pending reporter and they hit "Check Status")
    set_role_cookie(
        response,
        role=role,
        reporter_verified=row.get("reporter_verified", False),
        verification_requested=row.get("verification_requested", False),
        verification_revoked=row.get("verification_revoked", False),
    )
    set_profile_complete_cookie(response, profile_complete=profile_complete)

    return {
        "id": user["id"],
        "email": user["email"],
        "role": role,
        "full_name": row.get("full_name", ""),
        "trust_tier": row.get("trust_tier", "bronze"),
        "trust_points": row.get("trust_points", 0),
        "is_suspended": row.get("is_suspended", False),
        "profile_complete": profile_complete,
        "reporter_verified": row.get("reporter_verified", False),
        "verification_requested": row.get("verification_requested", False),
        "verification_revoked": row.get("verification_revoked", False),
        "avatar_url": row.get("avatar_url", ""),
        "bio": row.get("bio", ""),
        "location": row.get("location", ""),
        "organisation": row.get("organisation", ""),
        "phone": row.get("phone", ""),
        "created_at": row.get("created_at"),
    }


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    phone: Optional[str] = None
    organisation: Optional[str] = None
    avatar_url: Optional[str] = None

    @field_validator("full_name", "bio", "location", "organisation")
    @classmethod
    def sanitize_strings(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and len(v) > 500:
            raise ValueError("Field must be 500 characters or fewer")
        return v


@router.post("/update-profile", dependencies=[Depends(validate_csrf)])
@limiter.limit("15/minute")
async def update_profile(
    request: Request,
    body: UpdateProfileRequest,
    user: dict = Depends(_get_verified_user),
):
    """Update editable profile fields for the current user."""
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    user_id = user["id"]

    # Fetch current role so we can gate reporter-only fields
    try:
        row_resp = supabase_admin.table("users").select("role").eq("id", user_id).single().execute()
        current_role = (row_resp.data or {}).get("role", "user")
    except Exception:
        current_role = "user"

    update_data: dict = {}
    if body.full_name is not None:
        update_data["full_name"] = body.full_name[:500]
    if body.bio is not None:
        update_data["bio"] = body.bio[:500]
    if body.location is not None:
        update_data["location"] = body.location[:500]
    if body.avatar_url is not None:
        update_data["avatar_url"] = body.avatar_url
    if current_role in ("reporter", "admin"):
        if body.phone is not None:
            update_data["phone"] = body.phone[:50]
        if body.organisation is not None:
            update_data["organisation"] = body.organisation[:500]

    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")

    try:
        supabase_admin.table("users").update(update_data).eq("id", user_id).execute()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profile update failed: {str(e)}")

    return {"status": "ok", **update_data}


ALLOWED_ASSET_FOLDERS = {"avatars", "id-documents"}
ASSET_MAX_SIZE = 10 * 1024 * 1024  # 10 MB


@router.post("/upload-asset", dependencies=[Depends(validate_csrf)])
@limiter.limit("10/minute")
async def upload_asset(
    request: Request,
    folder: str,
    file: UploadFile = File(...),
    user: dict = Depends(_get_verified_user),
):
    """
    Upload a profile image (avatar) or ID document image to S3.
    Returns the public S3 URL.

    Query param `folder`: must be one of 'avatars' or 'id-documents'.
    """
    if folder not in ALLOWED_ASSET_FOLDERS:
        raise HTTPException(status_code=400, detail="Invalid folder. Must be 'avatars' or 'id-documents'.")

    if not file.content_type or not (
        file.content_type.startswith("image/") or file.content_type == "application/pdf"
    ):
        raise HTTPException(status_code=400, detail="File must be an image or PDF.")

    contents = await file.read()
    if len(contents) > ASSET_MAX_SIZE:
        raise HTTPException(status_code=413, detail="File too large. Maximum size is 10 MB.")

    import uuid as _uuid
    import tempfile

    ext_parts = (file.filename or "file.jpg").split(".")
    ext = ext_parts[-1].lower() if len(ext_parts) > 1 else "jpg"
    user_id = user["id"]
    s3_key = f"{folder}/{user_id}/{_uuid.uuid4()}.{ext}"

    # Write to temp file then upload
    with tempfile.NamedTemporaryFile(delete=False, suffix=f".{ext}") as tmp:
        tmp.write(contents)
        tmp_path = tmp.name

    try:
        if not storage_service.is_configured():
            raise HTTPException(status_code=500, detail="Storage not configured on the server.")
        url = storage_service.upload_file(tmp_path, s3_key, content_type=file.content_type)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")
    finally:
        import os as _os
        try:
            _os.remove(tmp_path)
        except Exception:
            pass

    return {"url": url, "key": s3_key}
