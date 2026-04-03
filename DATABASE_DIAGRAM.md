# WASTEVISION - DATABASE SCHEMA DIAGRAM

```
┌─────────────────────────────────────────────────────────────────────┐
│                              USERS                                  │
├─────────────────────────────────────────────────────────────────────┤
│ PK  id                UUID                                          │
│ UQ  email             TEXT                                          │
│     role              TEXT (user/reporter/admin)                    │
│     full_name         TEXT                                          │
│     is_suspended      BOOLEAN                                       │
│     trust_tier        TEXT                                          │
│     trust_points      INTEGER                                       │
│     created_at        TIMESTAMPTZ                                   │
│     ─────────────────────────────────────────────────────           │
│     profile_complete  BOOLEAN                                       │
│     bio               TEXT                                          │
│     location          VARCHAR(255)                                  │
│     organisation      VARCHAR(255)                                  │
│     phone             VARCHAR(50)                                   │
└─────────────────────────────────────────────────────────────────────┘
               │
               │ 1:N
               ↓
┌─────────────────────────────────────────────────────────────────────┐
│                            REPORTS                                  │
├─────────────────────────────────────────────────────────────────────┤
│ PK  id                UUID                                          │
│ FK  user_id           UUID → users(id) ON DELETE CASCADE            │
│     latitude          DOUBLE PRECISION                              │
│     longitude         DOUBLE PRECISION                              │
│     status            TEXT (pending/verified/in_progress/cleaned)   │
│     severity          TEXT (low/medium/high/critical)               │
│     description       TEXT                                          │
│     image_url         TEXT                                          │
│     created_at        TIMESTAMPTZ                                   │
│     updated_at        TIMESTAMPTZ                                   │
└─────────────────────────────────────────────────────────────────────┘
               │
               ├────────────────────┬────────────────────┐
               │ 1:N                │ 1:N                │ 1:1
               ↓                    ↓                    ↓
┌──────────────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│      DETECTIONS          │  │    MAP_PINS      │  │    (Future:      │
├──────────────────────────┤  ├──────────────────┤  │  CLEANUP_JOBS)   │
│ PK id          UUID      │  │ PK id      UUID  │  └──────────────────┘
│ FK report_id   UUID →    │  │ FK report_id →   │
│    class_name  TEXT      │  │    latitude      │
│    confidence  DOUBLE    │  │    longitude     │
│    bbox_x1     DOUBLE    │  │    severity      │
│    bbox_y1     DOUBLE    │  │    primary_class │
│    bbox_x2     DOUBLE    │  │    thumbnail_url │
│    bbox_y2     DOUBLE    │  │    total_objects │
│    created_at  TIMESTAMP │  │    created_at    │
└──────────────────────────┘  └──────────────────┘


┌─────────────────────────────────────────────────────────────────────┐
│                           ANALYTICS                                 │
├─────────────────────────────────────────────────────────────────────┤
│ PK  id                      UUID                                    │
│ UQ  user_id                 UUID → users(id) ON DELETE CASCADE      │
│     total_reports           INTEGER                                 │
│     approved_reports        INTEGER                                 │
│     rejected_reports        INTEGER                                 │
│     total_objects_found     INTEGER                                 │
│     cleanups_completed      INTEGER                                 │
│     avg_confidence          DOUBLE PRECISION                        │
│     most_common_class       VARCHAR(100)                            │
│     updated_at              TIMESTAMPTZ                             │
└─────────────────────────────────────────────────────────────────────┘
               ↑
               │ 1:1
               │
         ┌─────┴─────┐
         │   users   │
         └───────────┘
```

---

## KEY RELATIONSHIPS

### One-to-Many (1:N)
- **users → reports:** One user can submit many reports
- **reports → detections:** One report can have many AI detections
- **reports → map_pins:** One report can have one map pin (denormalized for performance)

### One-to-One (1:1)
- **users → analytics:** Each user has exactly one analytics record

---

## DATA FLOW

```
1. USER SIGNUP
   ┌──────────┐
   │ Sign Up  │
   └────┬─────┘
        ↓
   ┌──────────────────┐
   │ auth.users       │ ← Supabase Auth
   └────┬─────────────┘
        ↓ (trigger)
   ┌──────────────────┐
   │ public.users     │ ← App User Table
   │ profile_complete │
   │ = FALSE          │
   └────┬─────────────┘
        ↓
   ┌──────────────────┐
   │ Complete Profile │ → Sets profile_complete = TRUE
   └──────────────────┘


2. SUBMIT REPORT
   ┌──────────────┐
   │ Upload Image │
   └──────┬───────┘
          ↓
   ┌────────────────────┐
   │ FastAPI /detect    │ ← YOLO Detection
   └──────┬─────────────┘
          ↓
   ┌────────────────────┐
   │ Create Report      │
   │ + Detections       │
   └──────┬─────────────┘
          ↓
   ┌────────────────────┐
   │ Admin Review       │
   └──────┬─────────────┘
          ↓ (if approved)
   ┌────────────────────┐
   │ Create Map Pin     │ ← Visible on map
   └────────────────────┘
```

---

## STORAGE ARCHITECTURE

```
┌─────────────────────────────────────────────────────────────┐
│                    SUPABASE STORAGE                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Bucket: "waste images"                                     │
│  ├── user_id/                                               │
│  │   ├── report_uuid_1.jpg                                  │
│  │   ├── report_uuid_2.jpg                                  │
│  │   └── report_uuid_3.jpg                                  │
│  │                                                           │
│  └── Public Read Access ✓                                   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
           ↑
           │ image_url references
           │
    ┌──────┴────────┐
    │    reports    │
    │  image_url    │
    └───────────────┘
```

---

## INDEXES FOR PERFORMANCE

```
users:
  ✓ PRIMARY KEY (id)
  ✓ UNIQUE (email)
  ✓ INDEX (profile_complete)  ← Fast filtering for incomplete profiles

reports:
  ✓ PRIMARY KEY (id)
  ✓ FOREIGN KEY (user_id)

detections:
  ✓ PRIMARY KEY (id)
  ✓ FOREIGN KEY (report_id)

map_pins:
  ✓ PRIMARY KEY (id)
  ✓ FOREIGN KEY (report_id)

analytics:
  ✓ PRIMARY KEY (id)
  ✓ UNIQUE (user_id)
```

---

**Legend:**
- PK = Primary Key
- FK = Foreign Key
- UQ = Unique Constraint
- → = References (Foreign Key)
- 1:N = One-to-Many Relationship
- 1:1 = One-to-One Relationship
