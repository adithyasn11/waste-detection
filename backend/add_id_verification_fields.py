"""
Add ID verification fields migration
Adds id_number and id_image_url columns to users table for reporter verification
"""
import os
from dotenv import load_dotenv
import psycopg2

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL").strip('"')

if not DATABASE_URL:
    print("ERROR: Missing DATABASE_URL in .env")
    exit(1)

try:
    print("Connecting to database...")
    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor()

    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS id_number VARCHAR(100);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS id_image_url TEXT;",
    ]

    for stmt in statements:
        try:
            print(f"  {stmt[:70]}...")
            cur.execute(stmt)
            conn.commit()
            print("    Done")
        except psycopg2.Error as e:
            print(f"    Warning: {e}")
            conn.rollback()

    print("\nMigration complete. Added:")
    print("  - id_number (VARCHAR 100)")
    print("  - id_image_url (TEXT)")

    cur.close()
    conn.close()

except Exception as e:
    print(f"Error: {e}")
    exit(1)
