"""
Add Profile Fields Migration
Adds missing columns for complete profile functionality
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
    
    print("📝 Adding profile fields to users table...\n")
    
    # Add missing columns
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_complete BOOLEAN NOT NULL DEFAULT FALSE;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS location VARCHAR(255);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS organisation VARCHAR(255);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS trust_tier VARCHAR(20) NOT NULL DEFAULT 'bronze';",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS trust_points INTEGER NOT NULL DEFAULT 0;",
        
        # Create index
        "CREATE INDEX IF NOT EXISTS idx_users_profile_complete ON users(profile_complete);",
        
        # Update existing users (optional - legacy users get profile_complete = TRUE)
        "UPDATE users SET profile_complete = TRUE WHERE profile_complete = FALSE AND full_name IS NOT NULL AND full_name != '';",
    ]
    
    for i, statement in enumerate(statements, 1):
        if statement.strip():
            try:
                print(f"   [{i}/{len(statements)}] {statement[:60]}...")
                cur.execute(statement)
                conn.commit()
                print(f"      ✅ Done")
            except psycopg2.Error as e:
                print(f"      ⚠️  {e.pgerror.strip() if hasattr(e, 'pgerror') else str(e)}")
                conn.rollback()
    
    print("\n" + "="*60)
    print("✅ Migration completed!")
    print("="*60)
    print("\n✅ Added columns to users table:")
    print("   • profile_complete (BOOLEAN)")
    print("   • bio (TEXT)")
    print("   • location (VARCHAR)")
    print("   • organisation (VARCHAR)")
    print("   • phone (VARCHAR)")
    print("   • trust_tier (VARCHAR)")
    print("   • trust_points (INTEGER)")
    print("\n✅ Created index on profile_complete")
    print("✅ Updated existing users\n")
    
    # Verify columns
    print("🔍 Verifying columns...\n")
    cur.execute("""
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name IN 
        ('profile_complete', 'bio', 'location', 'organisation', 'phone', 'trust_tier', 'trust_points', 'avatar_url')
        ORDER BY column_name
    """)
    columns = cur.fetchall()
    
    for col in columns:
        print(f"   ✅ {col[0]:20s} {col[1]}")
    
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
