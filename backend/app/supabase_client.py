import os
from supabase import create_client, Client
from typing import Optional

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

# Always define supabase — avoids NameError on import when env vars are missing
supabase: Optional[Client] = None

if not SUPABASE_URL or not SUPABASE_KEY:
    print("WARNING: Missing Supabase credentials in .env. Database connection will fail.")
else:
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
