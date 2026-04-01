from fastapi import HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.supabase_client import supabase

security = HTTPBearer()


async def verify_jwt_token(credentials: HTTPAuthorizationCredentials = Security(security)) -> dict:
    """
    Validates the Supabase JWT and fetches role + suspension status from users table.
    Returns { id, email, role }.
    """
    token = credentials.credentials
    try:
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")

        auth_user = user_resp.user

        # Fetch role and suspension from users table
        row_resp = supabase.table("users").select("role, is_suspended").eq("id", auth_user.id).single().execute()

        if not row_resp.data:
            # User authenticated but not yet in users table — treat as basic user
            return {"id": auth_user.id, "email": auth_user.email, "role": "user"}

        row = row_resp.data
        if row.get("is_suspended"):
            raise HTTPException(status_code=403, detail="Account suspended")

        return {
            "id": auth_user.id,
            "email": auth_user.email,
            "role": row.get("role", "user"),
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")


def require_role(*roles: str):
    """
    FastAPI dependency factory that allows only users with specific roles.
    Usage: user = Depends(require_role("admin", "reporter"))
    """
    async def check(user: dict = Security(security)):
        # Re-use verify_jwt_token logic
        from fastapi.security import HTTPAuthorizationCredentials
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=user.credentials)
        verified = await verify_jwt_token(creds)
        if verified["role"] not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return verified
    return check


# Backwards-compatible alias used in existing reports router
async def get_current_user(credentials: HTTPAuthorizationCredentials = Security(security)):
    """
    Validates the Supabase JWT Token on backend requests.
    Returns the authenticated user object (with .id attribute).
    """
    token = credentials.credentials
    try:
        user_resp = supabase.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(status_code=401, detail="Invalid auth token")
        return user_resp.user
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")
