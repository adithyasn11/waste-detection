import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()
db_url = os.getenv("DATABASE_URL")

if not db_url:
    raise ValueError("DATABASE_URL is not set in .env")
sql_file = r"d:\waste management\supabase\migrations\20260331000000_phase1_core_tables.sql"

print(f"Applying migration: {sql_file}")

try:
    with open(sql_file, "r", encoding="utf-8") as f:
        sql = f.read()

    conn = psycopg2.connect(db_url)
    conn.autocommit = True
    cursor = conn.cursor()
    
    print("Resetting database (dropping existing Phase 1 tables)...")
    # Reset all relevant tables to start completely fresh
    cursor.execute("DROP TABLE IF EXISTS analytics CASCADE;")
    cursor.execute("DROP TABLE IF EXISTS map_pins CASCADE;")
    cursor.execute("DROP TABLE IF EXISTS detections CASCADE;")
    cursor.execute("DROP TABLE IF EXISTS reports CASCADE;")
    cursor.execute("DROP TABLE IF EXISTS users CASCADE;")
    
    print("Executing Phase 1 migration script...")
    cursor.execute(sql)
    print("SUCCESS: Database fully reset and Phase 1 migration applied seamlessly.")

except Exception as e:
    print(f"ERROR: Failed to run migration. {e}")
finally:
    if 'cursor' in locals():
        cursor.close()
    if 'conn' in locals():
        conn.close()
