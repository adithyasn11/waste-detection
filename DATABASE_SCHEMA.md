# WASTEVISION - COMPLETE DATABASE SCHEMA

Generated: 2026-04-02

---

## PUBLIC SCHEMA TABLES

### 1. USERS TABLE

**Purpose:** Stores user accounts, roles, and profile information

```sql
CREATE TABLE users (
  id                UUID PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,
  role              TEXT NOT NULL DEFAULT 'user',
  full_name         TEXT DEFAULT '',
  is_suspended      BOOLEAN DEFAULT false,
  trust_tier        TEXT DEFAULT 'bronze',
  trust_points      INTEGER DEFAULT 0,
  created_at        TIMESTAMPTZ DEFAULT now(),
  
  -- Profile fields (added 2026-04-02)
  profile_complete  BOOLEAN NOT NULL DEFAULT false,
  bio               TEXT,
  location          VARCHAR(255),
  organisation      VARCHAR(255),
  phone             VARCHAR(50),
  
  CONSTRAINT users_role_check CHECK (role IN ('user', 'reporter', 'admin'))
);

CREATE UNIQUE INDEX users_pkey ON users(id);
CREATE UNIQUE INDEX users_email_key ON users(email);
CREATE INDEX idx_users_profile_complete ON users(profile_complete);
```

**Columns:**
- `id` - UUID, references auth.users(id)
- `email` - User email address (unique)
- `role` - User role: 'user', 'reporter', or 'admin'
- `full_name` - User's full name
- `is_suspended` - Account suspension status
- `trust_tier` - User trust level (bronze, silver, gold, platinum)
- `trust_points` - Accumulated trust score
- `created_at` - Account creation timestamp
- `profile_complete` - Whether user completed profile setup
- `bio` - User biography (max 280 chars in app)
- `location` - User location (City, Country)
- `organisation` - Reporter organization/team name
- `phone` - Reporter contact phone

---

### 2. REPORTS TABLE

**Purpose:** Stores waste reports submitted by users

```sql
CREATE TABLE reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  status      TEXT DEFAULT 'pending',
  severity    TEXT,
  description TEXT,
  image_url   TEXT,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  
  CONSTRAINT reports_status_check CHECK (status IN ('pending', 'verified', 'in_progress', 'cleaned', 'rejected')),
  CONSTRAINT reports_severity_check CHECK (severity IN ('low', 'medium', 'high', 'critical'))
);

CREATE UNIQUE INDEX reports_pkey ON reports(id);
```

**Columns:**
- `id` - Unique report identifier
- `user_id` - Reporter (foreign key to users)
- `latitude` - Report location latitude
- `longitude` - Report location longitude
- `status` - Report workflow status
- `severity` - Waste severity level
- `description` - Report description
- `image_url` - URL to uploaded image
- `created_at` - Report creation time
- `updated_at` - Last update time

---

### 3. DETECTIONS TABLE

**Purpose:** Stores AI detection results for each report

```sql
CREATE TABLE detections (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id   UUID REFERENCES reports(id) ON DELETE CASCADE,
  class_name  TEXT NOT NULL,
  confidence  DOUBLE PRECISION NOT NULL,
  bbox_x1     DOUBLE PRECISION,
  bbox_y1     DOUBLE PRECISION,
  bbox_x2     DOUBLE PRECISION,
  bbox_y2     DOUBLE PRECISION,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX detections_pkey ON detections(id);
```

**Columns:**
- `id` - Unique detection identifier
- `report_id` - Parent report (foreign key)
- `class_name` - Detected waste class (e.g., 'plastic_bottle')
- `confidence` - AI confidence score (0.0 - 1.0)
- `bbox_x1, bbox_y1, bbox_x2, bbox_y2` - Bounding box coordinates
- `created_at` - Detection timestamp

---

### 4. MAP_PINS TABLE

**Purpose:** Denormalized table for fast map rendering

```sql
CREATE TABLE map_pins (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID REFERENCES reports(id) ON DELETE CASCADE,
  latitude      DOUBLE PRECISION NOT NULL,
  longitude     DOUBLE PRECISION NOT NULL,
  severity      TEXT,
  primary_class TEXT,
  thumbnail_url TEXT,
  total_objects INTEGER DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX map_pins_pkey ON map_pins(id);
```

**Columns:**
- `id` - Unique pin identifier
- `report_id` - Associated report (foreign key)
- `latitude, longitude` - Pin location
- `severity` - Cached severity from report
- `primary_class` - Most detected waste class
- `thumbnail_url` - Cached thumbnail URL
- `total_objects` - Number of detected objects
- `created_at` - Pin creation time

---

### 5. ANALYTICS TABLE

**Purpose:** Stores aggregated user statistics

```sql
CREATE TABLE analytics (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  total_reports        INTEGER NOT NULL DEFAULT 0,
  approved_reports     INTEGER NOT NULL DEFAULT 0,
  rejected_reports     INTEGER NOT NULL DEFAULT 0,
  total_objects_found  INTEGER NOT NULL DEFAULT 0,
  cleanups_completed   INTEGER NOT NULL DEFAULT 0,
  avg_confidence       DOUBLE PRECISION,
  most_common_class    VARCHAR(100),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX analytics_pkey ON analytics(id);
CREATE UNIQUE INDEX analytics_user_id_key ON analytics(user_id);
```

**Columns:**
- `id` - Unique analytics record identifier
- `user_id` - User being tracked (unique, foreign key)
- `total_reports` - Total reports submitted
- `approved_reports` - Number of approved reports
- `rejected_reports` - Number of rejected reports
- `total_objects_found` - Total waste objects detected
- `cleanups_completed` - Number of cleanup jobs completed
- `avg_confidence` - Average AI confidence across reports
- `most_common_class` - Most frequently detected waste type
- `updated_at` - Last update timestamp

---

## STORAGE BUCKETS

### 1. waste images
- **Purpose:** Store uploaded waste images
- **Public:** Yes (read access)
- **Allowed MIME Types:** Not specified
- **Size Limit:** Not specified

---

## ROW LEVEL SECURITY (RLS)

### USERS Table Policies
- **Users own row:** Users can read/update their own row
- **Admins all users:** Admins have full access to all users

### REPORTS Table Policies
- **Anyone can view reports:** Public read access
- **Users can create reports:** Authenticated users can insert reports

### DETECTIONS Table Policies
- **Anyone can view detections:** Public read access

### MAP_PINS Table Policies
- **Anyone can view map pins:** Public read access

---

## FOREIGN KEY RELATIONSHIPS

```
users (id)
  ↓
  ├── reports (user_id) → ON DELETE CASCADE
  │     ↓
  │     ├── detections (report_id) → ON DELETE CASCADE
  │     └── map_pins (report_id) → ON DELETE CASCADE
  │
  └── analytics (user_id) → ON DELETE CASCADE
```

---

## INDEXES

### users
- Primary key: `id`
- Unique: `email`
- Index: `profile_complete` (for fast filtering)

### reports
- Primary key: `id`
- Foreign key: `user_id` → users

### detections
- Primary key: `id`
- Foreign key: `report_id` → reports

### map_pins
- Primary key: `id`
- Foreign key: `report_id` → reports

### analytics
- Primary key: `id`
- Unique: `user_id`

---

## CONSTRAINTS

### users
- `role` must be in ('user', 'reporter', 'admin')

### reports
- `status` must be in ('pending', 'verified', 'in_progress', 'cleaned', 'rejected')
- `severity` must be in ('low', 'medium', 'high', 'critical')

---

## CURRENT SCHEMA STATUS

✅ **All required columns exist**
✅ **Foreign keys properly configured**
✅ **RLS policies enabled**
✅ **Indexes optimized**
✅ **Profile fields added (2026-04-02)**

---

## MIGRATION HISTORY

1. **20260331000000_phase1_core_tables.sql** - Initial schema
2. **20260402000000_add_profile_fields.sql** - Added profile completion fields

---

**Last Updated:** 2026-04-02
**Database:** PostgreSQL (Supabase)
**Extensions:** PostGIS, uuid-ossp
