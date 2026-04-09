"""
Seed script: creates/updates the admin account.
Run once: python seed_admin.py
"""
import os, sys
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

from supabase import create_client

SUPABASE_URL = os.getenv("SUPABASE_URL")
SERVICE_KEY  = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SERVICE_KEY:
    sys.exit("ERROR: SUPABASE_URL / SUPABASE_SERVICE_KEY missing in .env")

admin_email    = "adithyakumar3698@gmail.com"
admin_password = "admin123"

client = create_client(SUPABASE_URL, SERVICE_KEY)

# ── 1. Check if auth user already exists ──────────────────────────────────────
existing_users = client.auth.admin.list_users()
auth_user = next((u for u in existing_users if u.email == admin_email), None)

if auth_user:
    uid = auth_user.id
    print(f"Auth user already exists: {uid}")
    # Make sure password is correct
    client.auth.admin.update_user_by_id(uid, {"password": admin_password})
    print("Password updated.")
else:
    result = client.auth.admin.create_user({
        "email": admin_email,
        "password": admin_password,
        "email_confirm": True,   # skip email verification
    })
    uid = result.user.id
    print(f"Auth user created: {uid}")

# ── 2. Upsert the public.users row with role = 'admin' ────────────────────────
client.table("users").upsert({
    "id":               uid,
    "email":            admin_email,
    "full_name":        "Adithya Kumar",
    "role":             "admin",
    "profile_complete": True,
    "trust_tier":       "gold",
    "trust_points":     1000,
    "reporter_verified":       False,
    "verification_requested":  False,
}, on_conflict="id").execute()

print("public.users row upserted with role=admin")
print("\nDone! Login at http://localhost:3000/auth/login")
print(f"  Email   : {admin_email}")
print(f"  Password: {admin_password}")
