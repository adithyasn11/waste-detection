import os
from supabase import create_client, Client
from typing import Optional

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")           # anon key — for auth token verification
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")  # service role — bypasses RLS

supabase: Optional[Client] = None       # anon client (auth ops)
supabase_admin: Optional[Client] = None # service role client (DB ops)

if not SUPABASE_URL or not SUPABASE_KEY:
    print("WARNING: Missing Supabase credentials in .env. Database connection will fail.")
else:
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

if SUPABASE_URL and SUPABASE_SERVICE_KEY:
    supabase_admin = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
else:
    print("WARNING: Missing SUPABASE_SERVICE_KEY — DB writes will fail due to RLS.")
    supabase_admin = supabase  # fallback to anon (will still fail RLS but won't crash)
