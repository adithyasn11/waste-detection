from fastapi import HTTPException, Security, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase, supabase_admin
import logging
import os
import jwt as pyjwt
from typing import Optional

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)  # auto_error=False to allow cookie fallback

SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET")


def _get_user_id_email_from_token(token: str) -> tuple[str, str]:
    """Verify token locally if JWT secret is set, else fall back to network call."""
    if SUPABASE_JWT_SECRET:
        try:
            payload = pyjwt.decode(
                token,
                SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
        except pyjwt.ExpiredSignatureError:
            raise HTTPException(status_code=401, detail="Token expired")
        except pyjwt.InvalidTokenError as e:
            raise HTTPException(status_code=401, detail=f"Invalid token: {e}")
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token: missing sub")
        return user_id, payload.get("email", "")
    else:
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")
        return user_resp.user.id, user_resp.user.email or ""


def _extract_token(request: Request, credentials: Optional[HTTPAuthorizationCredentials]) -> str:
    """
    Extract JWT token from HttpOnly cookie (preferred) or Authorization header (fallback).
    Returns the token string or raises HTTPException if none found.
    """
    # First, check HttpOnly cookie
    token = request.cookies.get("wv_access_token")
    if token:
        return token
    
    # Fall back to Authorization header for backward compatibility (API testing tools, etc.)
    if credentials and credentials.credentials:
        return credentials.credentials
    
    raise HTTPException(status_code=401, detail="Authentication required")


async def verify_jwt_token(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
) -> dict:
    """
    Validates the Supabase JWT and fetches role + suspension status from users table.
    Reads token from HttpOnly cookie first, falls back to Authorization header.
    Returns { id, email, role, profile_complete }.
    """
    token = _extract_token(request, credentials)
    
    try:
        user_id, email = _get_user_id_email_from_token(token)

        # Fetch role, suspension, and profile completion from users table
        row_resp = supabase_admin.table("users").select("role, is_suspended, profile_complete, reporter_verified, verification_revoked").eq("id", user_id).execute()

        if not row_resp.data:
            # User authenticated but not yet in users table — treat as basic user
            return {"id": user_id, "email": email, "role": "user", "profile_complete": False, "reporter_verified": False, "verification_revoked": False}

        row = row_resp.data[0]
        if row.get("is_suspended"):
            logger.warning(f"Suspended user attempted access: {user_id}")
            raise HTTPException(status_code=403, detail="Account suspended")

        return {
            "id": user_id,
            "email": email,
            "role": row.get("role", "user"),
            "profile_complete": row.get("profile_complete", False),
            "reporter_verified": row.get("reporter_verified", False),
            "verification_revoked": row.get("verification_revoked", False),
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Authentication failed: {str(e)}")
        raise HTTPException(status_code=401, detail="Authentication failed")


def require_role(*roles: str):
    """
    FastAPI dependency factory that allows only users with specific roles.
    Usage: user = Depends(require_role("admin", "reporter"))
    """
    async def check(
        request: Request,
        credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
    ):
        verified = await verify_jwt_token(request, credentials)
        if verified["role"] not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        # Block reporters whose verification has been revoked by an admin
        if verified["role"] == "reporter" and verified.get("verification_revoked"):
            raise HTTPException(status_code=403, detail="Reporter verification has been revoked")
        return verified
    return check


def require_profile_complete():
    """
    FastAPI dependency that requires profile_complete=True.
    Use on routes that should not be accessible until profile is complete.
    Usage: user = Depends(require_profile_complete())
    """
    async def check(
        request: Request,
        credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
    ):
        verified = await verify_jwt_token(request, credentials)
        if not verified.get("profile_complete", False):
            raise HTTPException(
                status_code=403, 
                detail="Profile completion required",
                headers={"X-Redirect": "/complete-profile"}
            )
        return verified
    return check


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
):
    """
    Validates the Supabase JWT Token on backend requests.
    Reads token from HttpOnly cookie first, falls back to Authorization header.
    Returns the authenticated user object (with .id attribute).
    Also validates that user is not suspended.
    """
    token = _extract_token(request, credentials)
    
    try:
        user_id, email = _get_user_id_email_from_token(token)

        # Check suspension status
        try:
            row_resp = supabase_admin.table("users").select("is_suspended").eq("id", user_id).execute()
            if row_resp.data and row_resp.data[0].get("is_suspended"):
                logger.warning(f"Suspended user attempted access via get_current_user: {user_id}")
                raise HTTPException(status_code=403, detail="Account suspended")
        except HTTPException:
            raise
        except Exception:
            pass  # If user row doesn't exist, allow (not suspended)

        # Return a minimal object with .id and .email attributes
        class _User:
            def __init__(self, uid, em):
                self.id = uid
                self.email = em
        return _User(user_id, email)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Authentication failed in get_current_user: {str(e)}")
        raise HTTPException(status_code=401, detail="Authentication failed")


async def validate_csrf(request: Request):
    """
    Validate CSRF token for state-changing requests.
    Compares the token in the wv_csrf_token cookie with the X-CSRF-Token header.
    """
    # Only validate for state-changing methods
    if request.method in ("POST", "PUT", "DELETE", "PATCH"):
        # Get token from cookie
        cookie_token = request.cookies.get("wv_csrf_token")
        # Get token from header
        header_token = request.headers.get("X-CSRF-Token")
        
        if not cookie_token or not header_token:
            raise HTTPException(status_code=403, detail="CSRF token missing")
        
        if cookie_token != header_token:
            raise HTTPException(status_code=403, detail="CSRF token mismatch")
