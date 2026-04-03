import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()
conn = psycopg2.connect(os.getenv('DATABASE_URL').strip('"'))
cur = conn.cursor()

print("\nusers table columns:")
print("-" * 80)
cur.execute("""
    SELECT column_name, data_type, character_maximum_length, is_nullable, column_default
    FROM information_schema.columns 
    WHERE table_name = 'users' 
    ORDER BY ordinal_position
""")

for col in cur.fetchall():
    max_len = f"({col[2]})" if col[2] else ""
    nullable = "NULL" if col[3] == "YES" else "NOT NULL"
    default = f" DEFAULT {col[4]}" if col[4] else ""
    print(f"{col[0]:25s} {col[1]}{max_len:15s} {nullable:10s}{default}")

cur.close()
conn.close()
