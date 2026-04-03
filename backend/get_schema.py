"""
Extract complete database schema
"""
import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()
conn = psycopg2.connect(os.getenv('DATABASE_URL').strip('"'))
cur = conn.cursor()

print("=" * 80)
print("WASTEVISION DATABASE SCHEMA")
print("=" * 80)

# Get all tables in public schema
cur.execute("""
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name
""")
tables = [row[0] for row in cur.fetchall()]

print(f"\nFound {len(tables)} tables in public schema\n")

for table in tables:
    print("\n" + "=" * 80)
    print(f"TABLE: {table}")
    print("=" * 80)
    
    # Get columns
    cur.execute("""
        SELECT 
            column_name, 
            data_type,
            character_maximum_length,
            is_nullable,
            column_default
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = %s
        ORDER BY ordinal_position
    """, (table,))
    
    columns = cur.fetchall()
    
    print("\nCOLUMNS:")
    print("-" * 80)
    for col in columns:
        col_name = col[0]
        col_type = col[1]
        max_len = f"({col[2]})" if col[2] else ""
        nullable = "NULL" if col[3] == "YES" else "NOT NULL"
        default = f" DEFAULT {col[4]}" if col[4] else ""
        
        print(f"  {col_name:30s} {col_type}{max_len:20s} {nullable:10s}{default}")
    
    # Get indexes
    cur.execute("""
        SELECT 
            indexname,
            indexdef
        FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = %s
        ORDER BY indexname
    """, (table,))
    
    indexes = cur.fetchall()
    if indexes:
        print("\nINDEXES:")
        print("-" * 80)
        for idx in indexes:
            print(f"  {idx[0]}")
            print(f"    {idx[1]}")
    
    # Get foreign keys
    cur.execute("""
        SELECT
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name,
            rc.delete_rule
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
        JOIN information_schema.referential_constraints AS rc
            ON tc.constraint_name = rc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' 
            AND tc.table_schema = 'public'
            AND tc.table_name = %s
    """, (table,))
    
    fkeys = cur.fetchall()
    if fkeys:
        print("\nFOREIGN KEYS:")
        print("-" * 80)
        for fk in fkeys:
            print(f"  {fk[0]} -> {fk[1]}.{fk[2]} (ON DELETE {fk[3]})")
    
    # Get constraints
    cur.execute("""
        SELECT 
            constraint_name,
            constraint_type
        FROM information_schema.table_constraints
        WHERE table_schema = 'public' AND table_name = %s
            AND constraint_type IN ('CHECK', 'UNIQUE')
        ORDER BY constraint_type, constraint_name
    """, (table,))
    
    constraints = cur.fetchall()
    if constraints:
        print("\nCONSTRAINTS:")
        print("-" * 80)
        for const in constraints:
            print(f"  {const[1]}: {const[0]}")

# Get storage buckets
print("\n\n" + "=" * 80)
print("STORAGE BUCKETS")
print("=" * 80)

cur.execute("""
    SELECT id, name, public, file_size_limit, allowed_mime_types
    FROM storage.buckets
    ORDER BY name
""")

buckets = cur.fetchall()
if buckets:
    for bucket in buckets:
        print(f"\nBucket: {bucket[1]}")
        print(f"  ID: {bucket[0]}")
        print(f"  Public: {bucket[2]}")
        print(f"  Size Limit: {bucket[3]} bytes ({bucket[3] / 1024 / 1024:.0f} MB)")
        if bucket[4]:
            print(f"  MIME Types: {', '.join(bucket[4])}")

# Get RLS policies
print("\n\n" + "=" * 80)
print("ROW LEVEL SECURITY POLICIES")
print("=" * 80)

for table in tables:
    cur.execute("""
        SELECT 
            policyname,
            permissive,
            roles,
            cmd,
            qual,
            with_check
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = %s
        ORDER BY policyname
    """, (table,))
    
    policies = cur.fetchall()
    if policies:
        print(f"\n{table.upper()}:")
        print("-" * 80)
        for policy in policies:
            print(f"  Policy: {policy[0]}")
            print(f"    Type: {policy[1]}")
            print(f"    Command: {policy[3]}")
            if policy[4]:
                print(f"    USING: {policy[4]}")
            if policy[5]:
                print(f"    WITH CHECK: {policy[5]}")
            print()

cur.close()
conn.close()

print("\n" + "=" * 80)
print("SCHEMA EXTRACTION COMPLETE")
print("=" * 80)
