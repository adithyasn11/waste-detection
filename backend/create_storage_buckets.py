"""
Create Supabase Storage buckets for profile images and ID documents.
Run once: python create_storage_buckets.py
"""
import os
from dotenv import load_dotenv
load_dotenv()

from supabase import create_client

url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_SERVICE_KEY")

if not url or not key:
    print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_KEY required in backend/.env")
    exit(1)

sb = create_client(url, key)

buckets_to_create = [
    ("avatars",      True),   # public — profile photos served directly via URL
    ("id-documents", False),  # private — only readable via service role (admin)
]

for name, is_public in buckets_to_create:
    try:
        sb.storage.create_bucket(name, options={"public": is_public})
        print(f"  Created bucket: {name} (public={is_public})")
    except Exception as e:
        msg = str(e)
        if "already exists" in msg.lower() or "duplicate" in msg.lower() or "409" in msg:
            print(f"  Bucket '{name}' already exists — skipping")
        else:
            print(f"  ERROR creating '{name}': {e}")

# Add SQL policies so the anon role can INSERT into both buckets
# (frontend uploads with anon key; reads are controlled by bucket public flag)
policies = [
    # avatars — anyone can upload (anon), anyone can read (public bucket)
    """
    do $$ begin
      if not exists (
        select 1 from pg_policies
        where schemaname='storage' and tablename='objects'
        and policyname='avatars_anon_insert'
      ) then
        execute 'create policy "avatars_anon_insert" on storage.objects
          for insert to anon
          with check (bucket_id = ''avatars'')';
      end if;
    end $$;
    """,
    # id-documents — anyone can upload (anon), nobody can read via URL (private bucket)
    """
    do $$ begin
      if not exists (
        select 1 from pg_policies
        where schemaname='storage' and tablename='objects'
        and policyname='id_docs_anon_insert'
      ) then
        execute 'create policy "id_docs_anon_insert" on storage.objects
          for insert to anon
          with check (bucket_id = ''id-documents'')';
      end if;
    end $$;
    """,
]

for sql in policies:
    try:
        sb.rpc("exec_sql", {"sql": sql}).execute()
        print("  Policy applied")
    except Exception as e:
        # exec_sql might not exist; fall back to raw postgrest
        try:
            import psycopg2
            from dotenv import load_dotenv
            db_url = os.getenv("DATABASE_URL", "").strip('"')
            if db_url:
                conn = psycopg2.connect(db_url)
                conn.autocommit = True
                cur = conn.cursor()
                cur.execute(sql)
                cur.close()
                conn.close()
                print("  Policy applied via direct DB")
        except Exception as e2:
            print(f"  Could not apply policy (may need to set manually in Supabase dashboard): {e2}")

print("\nDone. Buckets ready.")
print("  avatars      → public,  any user can upload")
print("  id-documents → private, any user can upload, only service-role can read")
