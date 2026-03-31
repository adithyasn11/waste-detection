import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()
db_url = os.getenv("DATABASE_URL")

if not db_url:
    raise ValueError("DATABASE_URL is not set in .env")

def run_seed():
    try:
        conn = psycopg2.connect(db_url)
        conn.autocommit = True
        cursor = conn.cursor()
        
        # Insert a dummy user so frontend tests pass FK constraints
        dummy_id = '00000000-0000-0000-0000-000000000000'
        
        cursor.execute("""
            INSERT INTO users (id, email, full_name, display_name, role)
            VALUES (%s, 'test@wastevision.ai', 'Test User', 'TestReporter', 'reporter')
            ON CONFLICT (id) DO NOTHING;
        """, (dummy_id,))
        
        cursor.execute("""
            INSERT INTO users (email, full_name, display_name, role)
            VALUES ('admin@wastevision.ai', 'Admin User', 'Admin', 'admin')
            ON CONFLICT (email) DO NOTHING;
        """)
        print("SEED SUCCESS: Dummy user inserted for Phase 3 testing.")

    except Exception as e:
        print("ERROR:", e)
    finally:
        if 'cursor' in locals():
            cursor.close()
        if 'conn' in locals():
            conn.close()

run_seed()
