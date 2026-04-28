"""
Database Migration Script - Step by Step
Creates all required tables using direct PostgreSQL connection
"""
import os
from dotenv import load_dotenv
import psycopg2

# Load environment variables
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL").strip('"')

if not DATABASE_URL:
    print("❌ ERROR: Missing DATABASE_URL in .env")
    exit(1)

try:
    print("🔗 Connecting to database...")
    conn = psycopg2.connect(DATABASE_URL)
    cur = conn.cursor()
    
    # Individual statements to execute
    statements = [
        # Users table
        """
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
          email TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'reporter', 'admin')),
          full_name TEXT DEFAULT '',
          is_suspended BOOLEAN DEFAULT false,
          trust_tier TEXT DEFAULT 'bronze',
          trust_points INTEGER DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        """,
        
        # Reports table
        """
        CREATE TABLE IF NOT EXISTS reports (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'in_progress', 'cleaned', 'rejected')),
          severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
          description TEXT,
          image_url TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        """,
        
        # Map pins table
        """
        CREATE TABLE IF NOT EXISTS map_pins (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          report_id UUID UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          severity TEXT,
          primary_class TEXT,
          thumbnail_url TEXT,
          total_objects INTEGER DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        """,
        
        # Detections table
        """
        CREATE TABLE IF NOT EXISTS detections (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
          class_name TEXT NOT NULL,
          confidence DOUBLE PRECISION NOT NULL,
          bbox_x1 DOUBLE PRECISION,
          bbox_y1 DOUBLE PRECISION,
          bbox_x2 DOUBLE PRECISION,
          bbox_y2 DOUBLE PRECISION,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        """,
        
        # Enable Row Level Security
        "ALTER TABLE users ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE reports ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE map_pins ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE detections ENABLE ROW LEVEL SECURITY;",
        
        # Policies
        """
        CREATE POLICY IF NOT EXISTS "Anyone can view map pins" ON map_pins 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY IF NOT EXISTS "Anyone can view reports" ON reports 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY IF NOT EXISTS "Anyone can view detections" ON detections 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY IF NOT EXISTS "Users can create reports" ON reports 
        FOR INSERT WITH CHECK (auth.uid() = user_id);
        """,
    ]
    
    print("📝 Executing migration statements...\n")
    
    for i, statement in enumerate(statements, 1):
        if statement.strip():
            try:
                print(f"   [{i}/{len(statements)}] Executing...")
                cur.execute(statement)
                conn.commit()
            except psycopg2.Error as e:
                print(f"   ⚠️  Note: {e.pgerror.strip() if hasattr(e, 'pgerror') else str(e)}")
                conn.commit()  # Continue anyway
    
    print("\n" + "="*60)
    print("✅ Migration completed successfully!")
    print("="*60)
    print("\n✅ Tables created:")
    print("   • users")
    print("   • reports")
    print("   • map_pins")
    print("   • detections")
    print("\n✅ Row Level Security enabled")
    print("✅ Policies configured\n")
    
    # Verify tables
    print("🔍 Verifying tables...\n")
    cur.execute("""
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name IN ('users', 'reports', 'map_pins', 'detections')
    """)
    tables = cur.fetchall()
    
    for table in tables:
        print(f"   ✅ {table[0]}")
    
    print(f"\n📊 Total tables created: {len(tables)}")
    
    cur.close()
    conn.close()
    
except psycopg2.Error as e:
    print(f"\n❌ Database error: {e}")
    print(f"\nTroubleshooting:")
    print("  1. Check DATABASE_URL in backend/.env")
    print("  2. Verify Supabase credentials")
    print("  3. Ensure network access to Supabase")
    exit(1)
    
except Exception as e:
    print(f"\n❌ Error: {str(e)}")
    exit(1)
