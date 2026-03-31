import psycopg2
db_url = "postgresql://postgres.htudsmumyizykvauhoxx:Adithya452005%40@aws-1-ap-south-1.pooler.supabase.com:5432/postgres"
conn = psycopg2.connect(db_url)
cursor = conn.cursor()
cursor.execute("SELECT column_name FROM information_schema.columns WHERE table_name='detections';")
print("detections columns:", [r[0] for r in cursor.fetchall()])
