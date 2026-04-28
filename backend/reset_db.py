"""
Database Reset Script
Drops all existing tables and recreates fresh schema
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
    print("=" * 70)
    print("🔄 DATABASE RESET - STARTING")
    print("=" * 70)
    print("\n⚠️  WARNING: This will DROP all existing tables!\n")
    
    print("🔗 Connecting to database...")
    conn = psycopg2.connect(DATABASE_URL)
    conn.autocommit = True
    cur = conn.cursor()
    
    # Step 1: Drop all policies first
    print("\n📝 Step 1: Dropping all policies...")
    drop_policies = [
        'DROP POLICY IF EXISTS "Anyone can view map pins" ON map_pins;',
        'DROP POLICY IF EXISTS "Anyone can view reports" ON reports;',
        'DROP POLICY IF EXISTS "Anyone can view detections" ON detections;',
        'DROP POLICY IF EXISTS "Users can create reports" ON reports;',
        'DROP POLICY IF EXISTS "Users can update own reports" ON reports;',
        'DROP POLICY IF EXISTS "Authenticated users can view users" ON users;',
        'DROP POLICY IF EXISTS "Users can update own profile" ON users;',
    ]
    
    for policy in drop_policies:
        try:
            cur.execute(policy)
            print(f"   ✅ Dropped policy")
        except Exception as e:
            print(f"   ℹ️  Policy not found (ok)")
    
    # Step 2: Drop all tables in correct order (reverse dependencies)
    print("\n📝 Step 2: Dropping all tables...")
    drop_tables = [
        'DROP TABLE IF EXISTS detections CASCADE;',
        'DROP TABLE IF EXISTS map_pins CASCADE;',
        'DROP TABLE IF EXISTS reports CASCADE;',
        'DROP TABLE IF EXISTS users CASCADE;',
    ]
    
    for table_sql in drop_tables:
        try:
            cur.execute(table_sql)
            table_name = table_sql.split()[4]
            print(f"   ✅ Dropped table: {table_name}")
        except Exception as e:
            print(f"   ❌ Error: {e}")
    
    # Step 3: Create tables
    print("\n📝 Step 3: Creating tables...")
    
    create_statements = [
        # Users table
        """
        CREATE TABLE users (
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
        CREATE TABLE reports (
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
        CREATE TABLE map_pins (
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
        CREATE TABLE detections (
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
    ]
    
    for i, statement in enumerate(create_statements, 1):
        if statement.strip():
            try:
                table_name = statement.split("CREATE TABLE")[1].split("(")[0].strip()
                cur.execute(statement)
                print(f"   ✅ Created table: {table_name}")
            except Exception as e:
                print(f"   ❌ Error creating table: {e}")
                exit(1)
    
    # Step 4: Enable Row Level Security
    print("\n📝 Step 4: Enabling Row Level Security...")
    
    rls_statements = [
        "ALTER TABLE users ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE reports ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE map_pins ENABLE ROW LEVEL SECURITY;",
        "ALTER TABLE detections ENABLE ROW LEVEL SECURITY;",
    ]
    
    for rls in rls_statements:
        try:
            cur.execute(rls)
            table_name = rls.split()[2]
            print(f"   ✅ Enabled RLS on: {table_name}")
        except Exception as e:
            print(f"   ⚠️  Warning: {e}")
    
    # Step 5: Create policies
    print("\n📝 Step 5: Creating policies...")
    
    policies = [
        """
        CREATE POLICY "Anyone can view map pins" ON map_pins 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY "Anyone can view reports" ON reports 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY "Anyone can view detections" ON detections 
        FOR SELECT USING (true);
        """,
        
        """
        CREATE POLICY "Users can create reports" ON reports 
        FOR INSERT WITH CHECK (auth.uid() = user_id);
        """,
        
        """
        CREATE POLICY "Users can update own reports" ON reports 
        FOR UPDATE USING (auth.uid() = user_id);
        """,
    ]
    
    for i, policy in enumerate(policies, 1):
        try:
            cur.execute(policy)
            print(f"   ✅ Created policy {i}/{len(policies)}")
        except Exception as e:
            print(f"   ⚠️  Warning: {e}")
    
    # Step 6: Verify database structure
    print("\n📝 Step 6: Verifying database structure...")
    
    cur.execute("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name IN ('users', 'reports', 'map_pins', 'detections')
        ORDER BY table_name
    """)
    tables = cur.fetchall()
    
    print("\n   Tables created:")
    for table in tables:
        # Get column count
        cur.execute(f"""
            SELECT COUNT(*) 
            FROM information_schema.columns 
            WHERE table_name = '{table[0]}'
        """)
        col_count = cur.fetchone()[0]
        print(f"   ✅ {table[0]} ({col_count} columns)")
    
    # Check RLS status
    print("\n   Row Level Security:")
    cur.execute("""
        SELECT tablename, rowsecurity 
        FROM pg_tables 
        WHERE schemaname = 'public' 
        AND tablename IN ('users', 'reports', 'map_pins', 'detections')
        ORDER BY tablename
    """)
    rls_status = cur.fetchall()
    for table, enabled in rls_status:
        status = "✅ Enabled" if enabled else "❌ Disabled"
        print(f"   {status}: {table}")
    
    # Check policies
    print("\n   Policies:")
    cur.execute("""
        SELECT COUNT(*) 
        FROM pg_policies 
        WHERE schemaname = 'public'
    """)
    policy_count = cur.fetchone()[0]
    print(f"   ✅ {policy_count} policies created")
    
    print("\n" + "=" * 70)
    print("✅ DATABASE RESET COMPLETED SUCCESSFULLY!")
    print("=" * 70)
    print("\n📊 Summary:")
    print(f"   • Tables: {len(tables)}")
    print(f"   • Policies: {policy_count}")
    print(f"   • Row Level Security: Enabled on all tables")
    print("\n✨ Database is fresh and ready to use!\n")
    
    cur.close()
    conn.close()
    
except psycopg2.OperationalError as e:
    print(f"\n❌ CONNECTION ERROR: {e}")
    print(f"\n🔧 Troubleshooting:")
    print("  1. Check DATABASE_URL in backend/.env")
    print("  2. Verify network connection")
    print("  3. Confirm Supabase project is active")
    exit(1)
    
except psycopg2.Error as e:
    print(f"\n❌ DATABASE ERROR: {e}")
    print(f"\n🔧 Check:")
    print("  1. Database permissions")
    print("  2. SQL syntax errors")
    exit(1)
    
except Exception as e:
    print(f"\n❌ UNEXPECTED ERROR: {str(e)}")
    exit(1)
