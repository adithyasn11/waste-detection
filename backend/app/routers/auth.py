from fastapi import APIRouter, HTTPException, Depends, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from typing import Optional
from app.supabase_client import supabase, supabase_admin
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["Auth"])
_security = HTTPBearer()


# ── Shared dependency ─────────────────────────────────────────────────────────

async def _get_verified_user(credentials: HTTPAuthorizationCredentials = Security(_security)) -> dict:
    """Internal dependency — validates JWT and returns {id, email, role}."""
    token = credentials.credentials
    try:
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")
        auth_user = user_resp.user

        # Try to fetch user row, but handle case where it doesn't exist yet
        try:
            row_resp = supabase_admin.table("users").select("role, is_suspended").eq("id", auth_user.id).execute()
            row = row_resp.data[0] if row_resp.data and len(row_resp.data) > 0 else {}
        except Exception:
            # If user row doesn't exist, create it with defaults
            try:
                supabase_admin.table("users").insert({
                    "id": auth_user.id,
                    "email": auth_user.email,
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

        return {"id": auth_user.id, "email": auth_user.email, "role": row.get("role", "user")}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")


# ── Request schemas ───────────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    email: EmailStr
    password: str
    role: str = "user"
    full_name: Optional[str] = ""  # Optional, will be set in complete-profile


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    access_token: Optional[str] = None


class CompleteProfileRequest(BaseModel):
    role: str                             # "user" | "reporter"
    full_name: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    avatar_url: Optional[str] = None
    # Reporter-specific
    organisation: Optional[str] = None
    phone: Optional[str] = None


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/signup")
async def signup(body: SignupRequest):
    """
    Create a new Supabase Auth user, then insert a row in the users table.
    Returns access_token, refresh_token, and user info.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    allowed_roles = {"user", "reporter", "admin"}
    if body.role not in allowed_roles:
        raise HTTPException(status_code=400, detail=f"Role must be one of: {allowed_roles}")

    try:
        auth_resp = supabase.auth.sign_up({
            "email": body.email,
            "password": body.password,
        })
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Signup failed: {str(e)}")

    if not auth_resp.user:
        raise HTTPException(status_code=400, detail="Signup failed: no user returned")

    auth_user = auth_resp.user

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
    return {
        "access_token": session.access_token if session else None,
        "refresh_token": session.refresh_token if session else None,
        "user": {
            "id": auth_user.id,
            "email": auth_user.email,
            "role": body.role,
            "full_name": body.full_name or "",
            "profile_complete": False,  # Frontend uses this to redirect to /complete-profile
        },
    }


@router.post("/login")
async def login(body: LoginRequest):
    """
    Authenticate with email + password via Supabase Auth.
    Fetches role and suspension status from users table.
    Returns access_token, refresh_token, and user info including role.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        auth_resp = supabase.auth.sign_in_with_password({
            "email": body.email,
            "password": body.password,
        })
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Login failed: {str(e)}")

    if not auth_resp.user or not auth_resp.session:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    auth_user = auth_resp.user

    # Fetch role and profile from users table
    try:
        row_resp = supabase_admin.table("users").select("role, is_suspended, full_name, trust_tier, trust_points, profile_complete").eq("id", auth_user.id).execute()
        row = row_resp.data[0] if row_resp.data and len(row_resp.data) > 0 else {}
    except Exception:
        row = {}

    if row.get("is_suspended"):
        raise HTTPException(status_code=403, detail="Account suspended")

    return {
        "access_token": auth_resp.session.access_token,
        "refresh_token": auth_resp.session.refresh_token,
        "user": {
            "id": auth_user.id,
            "email": auth_user.email,
            "role": row.get("role", "user"),
            "full_name": row.get("full_name", ""),
            "trust_tier": row.get("trust_tier", "bronze"),
            "trust_points": row.get("trust_points", 0),
            "profile_complete": row.get("profile_complete", False),
        },
    }


@router.post("/logout")
async def logout(body: LogoutRequest = None):
    """
    Signs out the current session via Supabase Auth.
    Accepts optional { access_token } body to revoke a specific session.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        if body and body.access_token:
            supabase.auth.admin.sign_out(body.access_token)
        else:
            supabase.auth.sign_out()
    except Exception:
        pass  # Best-effort

    return {"status": "logged_out"}


@router.post("/forgot-password")
async def forgot_password(body: ForgotPasswordRequest):
    """
    Triggers Supabase password reset email.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        supabase.auth.reset_password_email(body.email)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Reset failed: {str(e)}")

    return {"status": "reset_email_sent", "message": "If that email exists, a reset link has been sent."}


@router.post("/refresh")
async def refresh_token(body: RefreshRequest):
    """
    Exchange a refresh_token for a new access_token + refresh_token pair.
    Called by the frontend when the access token expires.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        session_resp = supabase.auth.refresh_session(body.refresh_token)
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Token refresh failed: {str(e)}")

    if not session_resp or not session_resp.session:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    session = session_resp.session
    return {
        "access_token": session.access_token,
        "refresh_token": session.refresh_token,
    }


class GoogleProvisionRequest(BaseModel):
    access_token: str
    user_id: str
    email: str
    full_name: Optional[str] = ""


@router.post("/google/provision")
async def google_provision(body: GoogleProvisionRequest):
    """
    Called by the frontend after it has completed the PKCE OAuth exchange
    via the Supabase JS client. Verifies the token, upserts the user row,
    and returns the role so the frontend can redirect appropriately.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Verify the token is legitimate
    try:
        user_resp = supabase.auth.get_user(body.access_token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid access token")
        auth_user = user_resp.user
        if auth_user.id != body.user_id:
            raise HTTPException(status_code=401, detail="Token/user mismatch")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Token verification failed: {str(e)}")

    # Upsert user row — preserve existing role if the user already exists
    try:
        supabase_admin.table("users").upsert({
            "id": body.user_id,
            "email": body.email,
            "role": "user",
            "full_name": body.full_name or "",
            "is_suspended": False,
            "trust_tier": "bronze",
            "trust_points": 0,
        }, on_conflict="id", ignore_duplicates=True).execute()
    except Exception as e:
        logger.warning(f"User provision warning: {e}")

    # Fetch the actual stored role
    try:
        row_resp = supabase_admin.table("users").select("role, full_name, trust_tier, trust_points, is_suspended").eq("id", body.user_id).single().execute()
        row = row_resp.data or {}
    except Exception:
        row = {}

    if row.get("is_suspended"):
        raise HTTPException(status_code=403, detail="Account suspended")

    return {
        "role": row.get("role", "user"),
        "full_name": row.get("full_name", body.full_name or ""),
        "trust_tier": row.get("trust_tier", "bronze"),
        "trust_points": row.get("trust_points", 0),
        "profile_complete": row.get("profile_complete", False),
    }


@router.post("/complete-profile")
async def complete_profile(body: CompleteProfileRequest, user: dict = Depends(_get_verified_user)):
    """
    Called once after first login (email/password or Google) to set role,
    display name, and other profile fields.
    Sets profile_complete = True so this page is never shown again.
    """
    if not supabase_admin:
        raise HTTPException(status_code=500, detail="Database not configured")

    allowed_roles = {"user", "reporter"}
    if body.role not in allowed_roles:
        raise HTTPException(status_code=400, detail="Role must be 'user' or 'reporter'")

    update_data: dict = {
        "role": body.role,
        "profile_complete": True,
    }
    if body.full_name is not None:
        update_data["full_name"] = body.full_name
    if body.bio is not None:
        update_data["bio"] = body.bio
    if body.location is not None:
        update_data["location"] = body.location
    # avatar_url removed - not in database schema
    if body.organisation is not None:
        update_data["organisation"] = body.organisation
    if body.phone is not None:
        update_data["phone"] = body.phone

    try:
        supabase_admin.table("users").update(update_data).eq("id", user["id"]).execute()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Profile update failed: {str(e)}")

    return {"status": "ok", "role": body.role, "profile_complete": True}


@router.get("/me")
async def get_me(user: dict = Depends(_get_verified_user)):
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

    return {
        "id": user["id"],
        "email": user["email"],
        "role": role,
        "full_name": row.get("full_name", ""),
        "trust_tier": row.get("trust_tier", "bronze"),
        "trust_points": row.get("trust_points", 0),
        "is_suspended": row.get("is_suspended", False),
        "profile_complete": profile_complete,
        "avatar_url": row.get("avatar_url", ""),
        "bio": row.get("bio", ""),
        "location": row.get("location", ""),
        "organisation": row.get("organisation", ""),
        "phone": row.get("phone", ""),
        "created_at": row.get("created_at"),
    }
