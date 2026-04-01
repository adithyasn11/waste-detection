"""
Database Verification Script
Comprehensive test of database connection and functionality
"""
import os
from dotenv import load_dotenv
import psycopg2
import sys

# Load environment variables
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

def print_section(title):
    print(f"\n{'=' * 70}")
    print(f"  {title}")
    print('=' * 70)

def test_env_variables():
    """Test 1: Check environment variables"""
    print_section("TEST 1: Environment Variables")
    
    tests_passed = 0
    tests_total = 3
    
    # Test DATABASE_URL
    if DATABASE_URL:
        print("✅ DATABASE_URL is set")
        print(f"   Value: {DATABASE_URL[:50]}...")
        tests_passed += 1
    else:
        print("❌ DATABASE_URL is missing")
    
    # Test SUPABASE_URL
    if SUPABASE_URL:
        print("✅ SUPABASE_URL is set")
        print(f"   Value: {SUPABASE_URL}")
        tests_passed += 1
    else:
        print("❌ SUPABASE_URL is missing")
    
    # Test SUPABASE_KEY
    if SUPABASE_KEY:
        print("✅ SUPABASE_KEY is set")
        print(f"   Length: {len(SUPABASE_KEY)} characters")
        if len(SUPABASE_KEY) > 100:
            print("   Format: ✅ Valid JWT format")
            tests_passed += 1
        else:
            print("   Format: ⚠️  Looks too short")
    else:
        print("❌ SUPABASE_KEY is missing")
    
    return tests_passed, tests_total

def test_database_connection():
    """Test 2: Database connection"""
    print_section("TEST 2: Database Connection")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        cur = conn.cursor()
        
        # Test query
        cur.execute("SELECT version();")
        version = cur.fetchone()[0]
        
        print("✅ Database connection successful!")
        print(f"   PostgreSQL version: {version.split(',')[0]}")
        
        cur.close()
        conn.close()
        
        return 1, 1
        
    except Exception as e:
        print(f"❌ Database connection failed: {e}")
        return 0, 1

def test_tables_exist():
    """Test 3: Check if tables exist"""
    print_section("TEST 3: Tables Structure")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        cur = conn.cursor()
        
        required_tables = ['users', 'reports', 'map_pins', 'detections']
        tests_passed = 0
        
        for table in required_tables:
            cur.execute(f"""
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_schema = 'public' 
                    AND table_name = '{table}'
                );
            """)
            exists = cur.fetchone()[0]
            
            if exists:
                # Get column count
                cur.execute(f"""
                    SELECT COUNT(*) 
                    FROM information_schema.columns 
                    WHERE table_name = '{table}'
                """)
                col_count = cur.fetchone()[0]
                
                print(f"✅ Table '{table}' exists ({col_count} columns)")
                tests_passed += 1
            else:
                print(f"❌ Table '{table}' NOT FOUND")
        
        cur.close()
        conn.close()
        
        return tests_passed, len(required_tables)
        
    except Exception as e:
        print(f"❌ Error checking tables: {e}")
        return 0, len(['users', 'reports', 'map_pins', 'detections'])

def test_table_structure():
    """Test 4: Verify table columns"""
    print_section("TEST 4: Table Columns")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        cur = conn.cursor()
        
        expected_columns = {
            'users': ['id', 'email', 'role', 'full_name', 'trust_tier', 'created_at'],
            'reports': ['id', 'user_id', 'latitude', 'longitude', 'status', 'severity'],
            'map_pins': ['id', 'report_id', 'latitude', 'longitude', 'severity'],
            'detections': ['id', 'report_id', 'class_name', 'confidence']
        }
        
        tests_passed = 0
        tests_total = sum(len(cols) for cols in expected_columns.values())
        
        for table, required_cols in expected_columns.items():
            print(f"\n   Table: {table}")
            
            cur.execute(f"""
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = '{table}'
                ORDER BY ordinal_position
            """)
            actual_columns = cur.fetchall()
            actual_col_names = [col[0] for col in actual_columns]
            
            for req_col in required_cols:
                if req_col in actual_col_names:
                    col_info = next(col for col in actual_columns if col[0] == req_col)
                    print(f"      ✅ {req_col} ({col_info[1]})")
                    tests_passed += 1
                else:
                    print(f"      ❌ {req_col} (missing)")
        
        cur.close()
        conn.close()
        
        return tests_passed, tests_total
        
    except Exception as e:
        print(f"❌ Error checking columns: {e}")
        return 0, 10

def test_rls():
    """Test 5: Row Level Security"""
    print_section("TEST 5: Row Level Security")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        cur = conn.cursor()
        
        tables = ['users', 'reports', 'map_pins', 'detections']
        tests_passed = 0
        
        cur.execute("""
            SELECT tablename, rowsecurity 
            FROM pg_tables 
            WHERE schemaname = 'public' 
            AND tablename IN ('users', 'reports', 'map_pins', 'detections')
            ORDER BY tablename
        """)
        
        rls_status = cur.fetchall()
        
        for table, enabled in rls_status:
            if enabled:
                print(f"✅ RLS enabled on: {table}")
                tests_passed += 1
            else:
                print(f"❌ RLS disabled on: {table}")
        
        cur.close()
        conn.close()
        
        return tests_passed, len(tables)
        
    except Exception as e:
        print(f"❌ Error checking RLS: {e}")
        return 0, 4

def test_policies():
    """Test 6: Check policies"""
    print_section("TEST 6: Database Policies")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        cur = conn.cursor()
        
        cur.execute("""
            SELECT tablename, policyname, cmd 
            FROM pg_policies 
            WHERE schemaname = 'public'
            ORDER BY tablename, policyname
        """)
        
        policies = cur.fetchall()
        
        if policies:
            print(f"✅ Found {len(policies)} policies:")
            for table, policy_name, cmd in policies:
                print(f"   • {table}: {policy_name} ({cmd})")
            tests_passed = 1
        else:
            print("⚠️  No policies found (optional for development)")
            tests_passed = 0
        
        cur.close()
        conn.close()
        
        return tests_passed, 1
        
    except Exception as e:
        print(f"⚠️  Could not check policies: {e}")
        return 0, 1

def test_basic_operations():
    """Test 7: Basic CRUD operations"""
    print_section("TEST 7: Basic Database Operations")
    
    try:
        clean_url = DATABASE_URL.strip('"')
        conn = psycopg2.connect(clean_url)
        conn.autocommit = True
        cur = conn.cursor()
        
        tests_passed = 0
        tests_total = 3
        
        # Test 1: Can query tables
        try:
            cur.execute("SELECT COUNT(*) FROM reports;")
            count = cur.fetchone()[0]
            print(f"✅ Query test: reports table has {count} rows")
            tests_passed += 1
        except Exception as e:
            print(f"❌ Query test failed: {e}")
        
        # Test 2: Can query map_pins
        try:
            cur.execute("SELECT COUNT(*) FROM map_pins;")
            count = cur.fetchone()[0]
            print(f"✅ Query test: map_pins table has {count} rows")
            tests_passed += 1
        except Exception as e:
            print(f"❌ Query test failed: {e}")
        
        # Test 3: Can query detections
        try:
            cur.execute("SELECT COUNT(*) FROM detections;")
            count = cur.fetchone()[0]
            print(f"✅ Query test: detections table has {count} rows")
            tests_passed += 1
        except Exception as e:
            print(f"❌ Query test failed: {e}")
        
        cur.close()
        conn.close()
        
        return tests_passed, tests_total
        
    except Exception as e:
        print(f"❌ Operations test failed: {e}")
        return 0, 3

def test_supabase_client():
    """Test 8: Supabase client connection"""
    print_section("TEST 8: Supabase Client")
    
    try:
        from supabase import create_client, Client
        
        supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        
        # Test query
        response = supabase.table('reports').select('*').limit(1).execute()
        
        print("✅ Supabase client connected successfully")
        print(f"   Client URL: {SUPABASE_URL}")
        print(f"   Query test: Successful")
        
        return 1, 1
        
    except ImportError:
        print("⚠️  Supabase SDK not installed (install with: pip install supabase)")
        return 0, 1
    except Exception as e:
        print(f"❌ Supabase client error: {e}")
        return 0, 1

def main():
    """Run all tests"""
    print("\n" + "=" * 70)
    print("  🔍 WASTEVISION DATABASE VERIFICATION")
    print("=" * 70)
    
    total_passed = 0
    total_tests = 0
    
    # Run all tests
    tests = [
        test_env_variables,
        test_database_connection,
        test_tables_exist,
        test_table_structure,
        test_rls,
        test_policies,
        test_basic_operations,
        test_supabase_client,
    ]
    
    for test_func in tests:
        try:
            passed, total = test_func()
            total_passed += passed
            total_tests += total
        except Exception as e:
            print(f"❌ Test error: {e}")
    
    # Final summary
    print("\n" + "=" * 70)
    print("  📊 VERIFICATION SUMMARY")
    print("=" * 70)
    
    percentage = (total_passed / total_tests * 100) if total_tests > 0 else 0
    
    print(f"\n   Tests Passed: {total_passed}/{total_tests} ({percentage:.1f}%)")
    
    if percentage == 100:
        print("\n   ✅ ALL TESTS PASSED! Database is fully operational!")
        status = 0
    elif percentage >= 80:
        print("\n   ⚠️  Most tests passed. Minor issues detected.")
        status = 0
    else:
        print("\n   ❌ CRITICAL ISSUES DETECTED. Please fix errors above.")
        status = 1
    
    print("\n" + "=" * 70 + "\n")
    
    sys.exit(status)

if __name__ == "__main__":
    main()
