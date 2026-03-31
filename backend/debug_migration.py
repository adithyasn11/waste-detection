import psycopg2
import traceback
import os
from dotenv import load_dotenv

load_dotenv()
db_url = os.getenv("DATABASE_URL")

if not db_url:
    raise ValueError("DATABASE_URL is not set in .env")

def run():
    try:
        conn = psycopg2.connect(db_url)
        conn.autocommit = True
        cursor = conn.cursor()
        
        # Read file
        with open(r"d:\waste management\supabase\migrations\20260331000000_phase1_core_tables.sql", "r", encoding="utf-8") as f:
            sql = f.read()

        # Split statements by semicolon and run individually to see which one fails
        # Note: PLpgSQL blocks use $$ and contain semicolons. We need a better way.
        # Let's just run it all but print full traceback.
        cursor.execute(sql)
        print("Success.")
    except Exception as e:
        print("ERROR DETAILS:")
        print(str(e))
        traceback.print_exc()

run()
