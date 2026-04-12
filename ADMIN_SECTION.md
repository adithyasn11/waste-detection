# WasteVision — Admin Section: Complete Technical Reference

> **Last updated:** 2026-04-11  
> Covers every page, API endpoint, data flow, and system mechanic in the Admin portal.

---

## Table of Contents

1. [Role & Access](#1-role--access)
2. [Portal Layout & Navigation](#2-portal-layout--navigation)
3. [Page-by-Page Reference](#3-page-by-page-reference)
   - 3.1 [Dashboard (Home)](#31-dashboard-home)
   - 3.2 [Reports](#32-reports)
   - 3.3 [Users](#33-users)
   - 3.4 [Cleanup Tasks](#34-cleanup-tasks)
   - 3.5 [Hotspots](#35-hotspots)
   - 3.6 [Campaigns](#36-campaigns)
   - 3.7 [Feedback](#37-feedback)
   - 3.8 [Duplicates](#38-duplicates)
   - 3.9 [ML Models](#39-ml-models)
   - 3.10 [Analytics](#310-analytics)
   - 3.11 [Impact](#311-impact)
   - 3.12 [Activity Logs](#312-activity-logs)
4. [Security Architecture](#4-security-architecture)
5. [Data Flow Diagrams](#5-data-flow-diagrams)
6. [Backend API Reference](#6-backend-api-reference)
7. [Database Tables Used](#7-database-tables-used)
8. [Known Gaps & Stubs](#8-known-gaps--stubs)

---

## 1. Role & Access

An **Admin** has unrestricted access across the entire platform — all data, all users, all operations.

| Condition | Result |
|---|---|
| Not logged in | Redirected → `/auth/login?next=/admin` |
| Logged in, role ≠ `admin` | Redirected → `/map` |
| Logged in, role = `admin` | Full portal access |

All of this is enforced in `frontend/src/app/admin/layout.tsx` using the `AuthContext`.

> **Important:** Suspension check also runs at the API layer — suspended admins get HTTP 403 on every request, even if the frontend lets them in.

---

## 2. Portal Layout & Navigation

The admin portal has a **persistent left sidebar** with four sections:

### Overview
| Link | Page |
|---|---|
| Dashboard | `/admin` |
| Analytics | `/admin/analytics` |
| Impact | `/admin/impact` |

### Management
| Link | Page |
|---|---|
| Reports | `/admin/reports` |
| Users | `/admin/users` |
| Cleanup Tasks | `/admin/cleanup` |
| Hotspots | `/admin/hotspots` |
| Campaigns | `/admin/campaigns` |

### Quality
| Link | Page |
|---|---|
| Feedback | `/admin/feedback` |
| Duplicates | `/admin/duplicates` |
| ML Models | `/admin/models` |

### System
| Link | Page |
|---|---|
| Activity Logs | `/admin/logs` |

The sidebar footer shows the admin's name, email, and a logout button.  
The active page is highlighted with the gold accent colour (`#c8a96e`).

---

## 3. Page-by-Page Reference

---

### 3.1 Dashboard (Home)

**Route:** `/admin`  
**File:** `frontend/src/app/admin/page.tsx`

**What it does:**
- Shows a platform health overview with KPI cards across three areas: Reports, Users, and Cleanups
- Displays the 5 most-recent pending reports for immediate triage
- Shows the 10 most-recent admin activity log entries as a timeline
- Quick-action buttons to jump to Reports, Users, Cleanup, and Hotspots

#### KPI Cards

| Card | Value |
|---|---|
| Total Reports | Total count in `reports` table |
| Pending Review | Reports with `status = "pending"` — highlighted red if > 0 |
| Approved | Reports with `status = "approved"` |
| Rejected | Reports with `status = "rejected"` |
| Flagged | Reports with `is_flagged = true` |
| Total Users | All users across all roles |
| Active Cleanups | Cleanup tasks with `status = "open"` or `"in_progress"` |
| Completed Cleanups | Cleanup tasks with `status = "completed"` |

#### API calls

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/stats` | All KPI counts in one call |
| GET | `/api/admin/reports?limit=5&status=pending` | 5 most-recent pending reports |
| GET | `/api/admin/logs?limit=10` | 10 most-recent admin log entries |

**No auto-refresh** — the admin must reload the page to see new data.

---

### 3.2 Reports

**Route:** `/admin/reports`  
**File:** `frontend/src/app/admin/reports/page.tsx`

**Purpose:** Review, approve, reject, flag, or delete any waste report submitted on the platform.

#### Status Tabs
**All** / **Pending** / **Approved** / **Rejected** / **Flagged**

#### Table Columns
Thumbnail · Location · Primary Class · Severity badge · Object Count · Confidence % · Status badge · Submitted (date) · Actions

#### Report Detail Modal
Clicking a thumbnail opens a full detail view with:
- Full-resolution image
- All metadata: severity, class, confidence, location, address, city/state/country, description, flag reason, submission timestamp, Report ID
- Action buttons (context-sensitive based on current status)

#### Admin Actions

| Action | Availability | API call | What happens |
|---|---|---|---|
| Approve | Any status | `PUT /api/admin/reports/{id}/approve` | `status = "approved"`, logs action to `report_actions`, updates `analytics.total_waste_kg` for reporter |
| Reject | Any status | `PUT /api/admin/reports/{id}/reject` | Prompts for reason, `status = "rejected"`, logs action with reason |
| Flag | Any status | `PUT /api/admin/reports/{id}/flag` | Prompts for flag reason, `status = "flagged"`, `is_flagged = true`, logs action |
| Delete | Any status | `DELETE /api/admin/reports/{id}` | Hard-deletes report + all linked detections + all `report_actions` rows |

> **Note:** Reports submitted by reporters are auto-approved on submission (`status = "approved"` from the start). The pending queue is only populated if a separate "submit for review" flow is added in future.

#### Pagination
20 reports per page with offset-based navigation.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/admin/reports?limit=20&offset=X&status=Y` | Page load / tab switch / page change |
| PUT | `/api/admin/reports/{id}/approve` | Approve action |
| PUT | `/api/admin/reports/{id}/reject` | Reject action (body: `{ reason }`) |
| PUT | `/api/admin/reports/{id}/flag` | Flag action (body: `{ flag_reason }`) |
| DELETE | `/api/admin/reports/{id}` | Delete action (CSRF required) |

---

### 3.3 Users

**Route:** `/admin/users`  
**File:** `frontend/src/app/admin/users/page.tsx`

**Purpose:** Manage all platform accounts — roles, verification, trust tiers, and suspensions.

#### Role Tabs
**All** / **Users** / **Reporters** / **Admins**

#### Search
Client-side filter by name or email (no server-side search).

#### Table Columns
User (avatar + name + email) · Role badge · Status (Active / Suspended) · Verification (reporters only: Verified / Pending / Not Requested) · Trust (tier + raw points) · Joined date · Last Seen · Actions

#### Quick Actions (inline buttons)

| Button | Condition | API call |
|---|---|---|
| Verify | Reporter with `verification_requested = true` | `PUT /api/admin/users/{id}` with `{ reporter_verified: true }` |
| Suspend | Any non-admin, not already suspended | `PUT /api/admin/users/{id}` with `{ is_suspended: true }` |
| Unsuspend | Any suspended user | `PUT /api/admin/users/{id}` with `{ is_suspended: false }` |
| Edit | Any user | Opens Edit Modal |

> **Safety rule:** An admin cannot suspend themselves.

#### Edit Modal
Shows the user's name and email (read-only), then allows changing:
- **Role** — dropdown: `user` / `reporter` / `admin`
- **Trust Tier** — dropdown: `bronze` / `silver` / `gold` / `verified`
- **Reporter Verified** — checkbox
- **Account Suspended** — checkbox

Save calls `PUT /api/admin/users/{id}` with only the changed fields.

#### Pagination
20 users per page.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/admin/users?limit=20&offset=X&role=Y` | Page load / tab switch / page change |
| PUT | `/api/admin/users/{id}` | Any inline action or modal save |

---

### 3.4 Cleanup Tasks

**Route:** `/admin/cleanup`  
**File:** `frontend/src/app/admin/cleanup/page.tsx`

**Purpose:** Monitor and manage the full inventory of reporter-created cleanup operations.

> **Admin has no authority to create cleanup tasks.** Only reporters create tasks. Admin can only cancel or delete them.

#### Status Tabs
**All** / **Open** / **Proof Submitted** / **Completed** / **Cancelled**

#### Table Columns
Status badge · Priority badge · Title · Location · Created By (UUID prefix) · Proof Submitter (UUID prefix) · Created date · Proof (link if exists) · Actions

#### Admin Actions

| Action | Availability | API call |
|---|---|---|
| Cancel | Any status except `completed` / `cancelled` | `PUT /api/admin/cleanup/{id}/cancel` |
| Delete | Any status | `DELETE /api/admin/cleanup/{id}` (hard-delete, CSRF required) |

> Admin **cannot** confirm or reject proof — that authority belongs to the reporter who created the task. See the full reporter-side cleanup flow in `REPORTER_SECTION.md §3.8`.

#### Pagination
20 tasks per page.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/admin/cleanup?limit=20&offset=X&status=Y` | Page load / tab switch / page change |
| PUT | `/api/admin/cleanup/{id}/cancel` | Cancel action (CSRF required) |
| DELETE | `/api/admin/cleanup/{id}` | Delete action (CSRF required) |

---

### 3.5 Hotspots

**Route:** `/admin/hotspots`  
**File:** `frontend/src/app/admin/hotspots/page.tsx`

**Purpose:** View geographically clustered waste concentration areas across the platform.

**This page is read-only.** Admins have no management actions on hotspots.

#### Summary KPIs (top bar)
Total Approved Reports · Critical Reports · High Severity Reports · Hotspot Clusters

#### Hotspot Card Grid
Each card shows:
- Location (address if available, otherwise lat/lng)
- Worst severity badge
- Report count
- Object count  
- Dominant waste class
- Latest report timestamp

#### Hotspot Detail Modal
Clicking a card opens:
- Map thumbnail or representative image
- Full location info
- Severity, report count, total objects
- Dominant class + full class breakdown (tag pills)

#### How hotspots are computed
Hotspots are **not stored in the database**. They are computed on-the-fly in `backend/app/routers/hotspots.py` by:
1. Fetching all approved reports
2. Bucketing them into ~500 m grid cells based on truncated lat/lng
3. Each non-empty bucket is a "hotspot cluster"
4. The cluster inherits the worst severity, dominant class, and latest timestamp from its member reports

#### API calls

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/hotspots/summary` | KPI counts |
| GET | `/api/hotspots/?limit=50` | List of hotspot clusters |

---

### 3.6 Campaigns

**Route:** `/admin/campaigns`  
**File:** `frontend/src/app/admin/campaigns/page.tsx`

**Purpose:** Monitor all community cleanup campaigns and approve or reject pending submissions from reporters.

#### Summary Stats (top bar)
Total · Pending Approval · Active · Upcoming · Completed · Total Participants

#### Status Tabs
**All** / **Pending Approval** / **Active** / **Upcoming** / **Completed** / **Cancelled**

#### Table Columns
Campaign (name + area + description excerpt) · Status badge · Start / End dates · Participants (button opens modal) · Total Reports · Actions

#### Participants Modal
Clicking the Participants button shows a list of all joined members with: Name, Email, Joined date, Reports submitted count.

#### Admin Actions

| Action | Availability | API call | What happens |
|---|---|---|---|
| Approve | `pending_approval` only | `PUT /api/campaigns/{id}/approve` | Status set to `upcoming` or `active` or `completed` based on current time vs. campaign dates. Approval recorded (`approved_by`, `approved_at`). Campaign becomes visible to regular users. |
| Reject | `pending_approval` only | `PUT /api/campaigns/{id}/reject` | Prompts for rejection reason. Status set to `cancelled`. `rejection_reason` stored and visible to the reporter. |
| Cancel | `active` or `upcoming` | `DELETE /api/campaigns/{id}` | Status set to `cancelled`. |

> Reporters can see their rejected/cancelled campaigns (with the rejection reason) in the **My Campaigns** tab of their portal.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/campaigns/admin/all?status=Y` | Page load / tab switch |
| PUT | `/api/campaigns/{id}/approve` | Approve action (CSRF required) |
| PUT | `/api/campaigns/{id}/reject` | Reject action (CSRF required, body: `{ reason }`) |
| DELETE | `/api/campaigns/{id}` | Cancel action (CSRF required) |
| GET | `/api/campaigns/{id}/participants` | Participants modal open |

---

### 3.7 Feedback

**Route:** `/admin/feedback`  
**File:** `frontend/src/app/admin/feedback/page.tsx`

**Purpose:** Review community corrections to AI detection outputs, and mark items for model retraining.

When a user believes the AI mis-classified or missed a detection, they can submit feedback on a report. This page is where admins triage that feedback.

#### Status Tabs
**All** / **Unreviewed** / **Reviewed**

#### Table Columns
Correct? badge · Corrected Label · Comment (truncated) · Report ID · Review Status · Mark for Retrain? badge · Submitted date · Actions

#### Admin Actions

| Action | Availability | API call | What happens |
|---|---|---|---|
| Acknowledge | Unreviewed items | `PUT /api/admin/feedback/{id}/review` | Sets `admin_reviewed = true`, `mark_for_retrain = false`. Records `reviewed_by`, `reviewed_at`. |
| Mark for Retrain | Unreviewed items | `PUT /api/admin/feedback/{id}/review` | Sets `admin_reviewed = true`, `mark_for_retrain = true`. Item flagged for inclusion in next training batch. |

#### Pagination
20 items per page.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/admin/feedback?limit=20&offset=X&reviewed=Y` | Page load / tab switch / page change |
| PUT | `/api/admin/feedback/{id}/review` | Either action (body: `{ admin_reviewed: bool, mark_for_retrain: bool }`) |

---

### 3.8 Duplicates

**Route:** `/admin/duplicates`  
**File:** `frontend/src/app/admin/duplicates/page.tsx`

**Purpose:** Review near-duplicate report pairs flagged by a proximity-based similarity algorithm, to prevent double-counting waste incidents.

#### Scanning
A **Scan for Duplicates** button manually triggers the detection algorithm via `POST /api/duplicates/detect`. The scan compares approved reports by coordinates and class, grouping pairs that are geographically close with matching waste types.

#### Status Tabs
**All** / **Pending** / **Confirmed** / **Dismissed**

#### Table Columns
Report A (ID prefix) · Report B (ID prefix) · Similarity % (colour-coded: green < 70 %, amber < 90 %, red ≥ 90 %) · Distance (metres) · Status badge · Detected date · Actions

#### Admin Actions

| Action | Availability | API call | What happens |
|---|---|---|---|
| Confirm Duplicate | Pending pairs | `PUT /api/duplicates/{id}/review` | Sets status = `confirmed`. Both reports are treated as the same incident. |
| Dismiss | Pending pairs | `PUT /api/duplicates/{id}/review` | Sets status = `dismissed` (false positive). Both reports remain active. |

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/duplicates?status=Y` | Page load / tab switch |
| POST | `/api/duplicates/detect` | Scan button click (CSRF required) |
| PUT | `/api/duplicates/{id}/review` | Confirm or Dismiss action (body: `{ action: "confirm" | "dismiss" }`) |

---

### 3.9 ML Models

**Route:** `/admin/models`  
**File:** `frontend/src/app/admin/models/page.tsx`

**Purpose:** Track YOLO model versions and control which weights file the detection engine uses.

#### Model Card Grid
Each registered model version shown as a card with:
- Version name
- Architecture (e.g., `yolov8m`)
- mAP50 and mAP50-95 scores
- Epochs trained
- Input image size
- File size
- Weights path (filesystem path on the server)
- Status: **● Active** (green border) or Inactive
- Registered date

Only one model can be active at a time. The active model is used by all `POST /api/detect/` calls.

#### Admin Actions

| Action | Availability | API call | What happens |
|---|---|---|---|
| Activate | Inactive models only | `PUT /api/model-versions/{id}/activate` | Sets this model as active, deactivates all others. The YOLO service swaps to the new weights on the next request. |
| Delete | Inactive models only | `DELETE /api/model-versions/{id}` | Hard-deletes version record (does not delete the weights file on disk). |
| Register New | Always | Opens Register Modal | See below. |

#### Register Model Modal
Inputs:
- **Version Name** (required) — e.g., `v2.1-trained`
- **Architecture** — e.g., `yolov8m`
- **mAP50** (0–1 float)
- **mAP50-95** (0–1 float)
- **Epochs Trained** (integer)
- **Image Size** (integer, e.g., `768`)
- **File Size** (bytes)
- **Weights Path** — server filesystem path to the `.pt` file
- **Description** (optional notes)

Submit: `POST /api/model-versions`

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/model-versions` | Page load |
| POST | `/api/model-versions` | Register modal submit |
| PUT | `/api/model-versions/{id}/activate` | Activate button (CSRF required) |
| DELETE | `/api/model-versions/{id}` | Delete button (CSRF required) |

---

### 3.10 Analytics

**Route:** `/admin/analytics`  
**File:** `frontend/src/app/admin/analytics/page.tsx`

**Purpose:** Quick platform-wide statistics overview with simple bar charts.

#### KPI Cards
Total Reports · Total Users · Approval Rate % · Detection Classes count

#### Bar Charts (grid layout)
- Reports by Status (approved / pending / rejected / flagged)
- Reports by Severity (critical / high / medium / low)
- Detection Classes (object class distribution)
- Users by Role (admin / reporter / user)

#### API calls

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/admin/analytics/overview` | All KPIs + breakdowns in one response |

> For deeper visualisations, see the [Impact page](#311-impact) which uses the same endpoint but renders much richer charts.

---

### 3.11 Impact

**Route:** `/admin/impact`  
**File:** `frontend/src/app/admin/impact/page.tsx`

**Purpose:** Comprehensive platform-wide environmental impact dashboard with trend charts and multi-dimensional breakdowns.

#### Section 1 — Key Platform Metrics (8 KPI cards)

| Card | Detail |
|---|---|
| Total Reports | Count + approval rate % |
| Community Members | Total + reporter/user split |
| Waste Removed | kg + plastic-bottles equivalent |
| CO₂ Offset | kg |
| Cleanup Tasks | Total count + completed count |
| Campaigns | Total + currently active |
| Waste Objects Detected | AI-detected object count |
| Approval Rate | % with colour coding (green / amber / red) |

#### Section 2 — 12-Month Activity Trend
Grouped bar chart of the last 12 calendar months showing:
- Reports submitted
- Cleanups completed
- New users registered

#### Section 3 — Reports Analysis (3-column grid)
- **Severity Distribution** — stacked bar: critical / high / medium / low
- **Report Status** — approved / pending / rejected / flagged breakdown
- **Waste Types Detected** — class breakdown (general_waste, plastic_bag, plastic_bottle)

#### Section 4 — Cleanup & Community (3-column grid)
- **Cleanup Status** — donut chart of open / proof_submitted / completed / cancelled
- **Cleanup Priority** — critical / high / medium / low bars
- **Community Roles** — donut of admin / reporter / user proportions

#### Section 5 — Hotspot Cities + Campaigns
- **Top Hotspot Cities** — ranked bar chart of cities with the most waste reports
- **Campaign Status** — donut chart
- **Environmental Summary** — key metrics list (waste diverted, CO₂ saved, bottles equivalent)

A **Refresh** button manually reloads all analytics data.

#### API calls

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/admin/analytics/overview` | Complete analytics payload (all sections above) |

#### Analytics response structure
```json
{
  "total_reports": 412,
  "total_users": 89,
  "total_cleanups": 34,
  "total_campaigns": 7,
  "completed_cleanups": 21,
  "total_waste_kg": 840.5,
  "plastic_bottles_equivalent": 33620,
  "co2_saved_kg": 5043,
  "approval_rate": 91.2,
  "severity_breakdown": { "critical": 12, "high": 88, "medium": 210, "low": 102 },
  "status_breakdown": { "approved": 376, "pending": 14, "rejected": 18, "flagged": 4 },
  "class_breakdown": { "general_waste": 180, "plastic_bag": 140, "plastic_bottle": 92 },
  "role_breakdown": { "admin": 2, "reporter": 23, "user": 64 },
  "cleanup_status_breakdown": { "open": 8, "proof_submitted": 5, "completed": 21 },
  "cleanup_priority_breakdown": { "critical": 3, "high": 12, "medium": 15, "low": 4 },
  "campaign_status_breakdown": { "upcoming": 2, "active": 3, "completed": 2 },
  "monthly_timeline": [
    { "month": "2025-05", "reports": 12, "cleanups": 2, "new_users": 5 }
  ],
  "top_cities": [
    { "city": "Bangalore", "report_count": 89 }
  ]
}
```

---

### 3.12 Activity Logs

**Route:** `/admin/logs`  
**File:** `frontend/src/app/admin/logs/page.tsx`

**Purpose:** Audit trail of every state-changing admin action across the platform.

**This page is read-only.**

#### Table Columns
Status dot (colour-coded by action type) · Action · Admin ID (UUID prefix) · Target ID (UUID prefix or `–`) · Timestamp

#### Action type colour coding
Each action type is represented by a coloured dot for quick scanning (e.g., approve = green, reject = red, delete = dark red, flag = amber).

#### Pagination
30 log entries per page.

#### API calls

| Method | Endpoint | When |
|---|---|---|
| GET | `/api/admin/logs?limit=30&offset=X` | Page load / page change |

#### What gets logged
Every `PUT /admin/reports/{id}/approve`, `reject`, `flag`, and `DELETE /admin/reports/{id}` call writes a row to `admin_logs`. Campaign approvals, user suspensions, and other admin mutations are also logged.

---

## 4. Security Architecture

### Authentication
- Supabase JWT validated on every request via `backend/app/middleware/auth.py`
- JWT is read from an **HttpOnly cookie** (`wv_token`) first; falls back to `Authorization: Bearer` header
- JWT carries: `id`, `email`, `role`, `profile_complete`, `reporter_verified`

### Authorization
The `require_admin()` dependency is used on every admin endpoint. It calls `require_role("admin")` which:
1. Calls `get_current_user()` to validate the JWT
2. Checks `user["role"] == "admin"` — raises HTTP 403 if not
3. Checks `user.is_suspended` — raises HTTP 403 if suspended

### CSRF Protection
All state-changing requests (POST, PUT, DELETE) require a valid CSRF token:
- Backend sets a `wv_csrf_token` cookie on login (non-HttpOnly, readable by JS)
- Frontend reads the cookie and sends it as `X-CSRF-Token` header
- `validate_csrf(request)` in `auth.py` compares the two; mismatches raise HTTP 403

### Data Isolation
Unlike reporters (who only see their own data), admins see **all data platform-wide** with no row-level filters on their queries.

---

## 5. Data Flow Diagrams

### Report Approval Flow

```
Admin views /admin/reports → filter=pending
        │
        ▼
GET /api/admin/reports?status=pending
        │
   Returns list of pending reports
        │
        ▼
Admin clicks "Approve" on a report
        │
        ▼
PUT /api/admin/reports/{id}/approve
        │
        ├─→ UPDATE reports SET status='approved'
        ├─→ INSERT report_actions (action='approved', performed_by=admin_id)
        ├─→ UPDATE analytics SET total_waste_kg += estimated_waste_kg (for reporter)
        └─→ INSERT admin_logs (action='approve_report', target_id=report_id)
```

### Campaign Approval Flow

```
Reporter creates campaign → status='pending_approval'
        │   (not visible to regular users)
        │
        ▼
Admin views /admin/campaigns → tab=Pending Approval
        │
        ▼
GET /api/campaigns/admin/all?status=pending_approval
        │
        ▼
Admin clicks "Approve"
        │
        ▼
PUT /api/campaigns/{id}/approve
        │
        ├─→ Check current time vs. starts_at / ends_at
        │       now < starts_at  → status = 'upcoming'
        │       starts_at ≤ now ≤ ends_at → status = 'active'
        │       now > ends_at   → status = 'completed'
        ├─→ SET approved_by = admin_id, approved_at = now
        └─→ Campaign becomes visible to all authenticated users
```

### User Suspension Flow

```
Admin opens /admin/users
        │
        ▼
Admin clicks "Suspend" on a user row
        │
        ▼
PUT /api/admin/users/{id} { is_suspended: true }
        │
        ├─→ UPDATE users SET is_suspended = true
        └─→ All future JWT validations for that user return HTTP 403
             (check runs in get_current_user() on every request)
```

### Duplicate Detection Flow

```
Admin clicks "Scan for Duplicates"
        │
        ▼
POST /api/duplicates/detect
        │
        ├─→ Fetch all approved reports
        ├─→ For each pair within proximity threshold:
        │       compute similarity score (location + class match)
        │       if score > threshold → INSERT duplicates row (status='pending')
        │
        ▼
Admin reviews pending pairs
        │
        ├── Confirm → PUT /api/duplicates/{id}/review { action: 'confirm' }
        │       → status = 'confirmed'
        │
        └── Dismiss → PUT /api/duplicates/{id}/review { action: 'dismiss' }
                → status = 'dismissed'
```

---

## 6. Backend API Reference

### Admin Router (`/admin`)

All endpoints require `require_admin()`.

#### Users

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/admin/users` | — | List all users (limit, offset, role filter) |
| GET | `/admin/users/{user_id}` | — | Single user detail |
| PUT | `/admin/users/{user_id}` | ✓ | Update role, suspension, verification, trust tier/points |

**PUT body fields (all optional):**
```json
{
  "role": "reporter",
  "is_suspended": false,
  "reporter_verified": true,
  "trust_tier": "gold",
  "trust_points": 45
}
```

#### Reports

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/admin/reports` | — | List all reports (limit, offset, status filter) |
| PUT | `/admin/reports/{report_id}/approve` | ✓ | Approve report |
| PUT | `/admin/reports/{report_id}/reject` | ✓ | Reject with reason |
| PUT | `/admin/reports/{report_id}/flag` | ✓ | Flag with reason |
| DELETE | `/admin/reports/{report_id}` | ✓ | Hard-delete report + detections + actions |

#### Cleanup

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/admin/cleanup` | — | List all cleanup tasks (limit, offset, status filter) |
| PUT | `/admin/cleanup/{task_id}/cancel` | ✓ | Cancel a task |
| DELETE | `/admin/cleanup/{task_id}` | ✓ | Hard-delete task |

#### Stats, Logs, Feedback

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/admin/stats` | — | Dashboard KPI counts |
| GET | `/admin/logs` | — | Admin action audit log (limit, offset) |
| GET | `/admin/analytics/overview` | — | Full platform analytics payload |
| GET | `/admin/feedback` | — | List feedback items (limit, offset, reviewed filter) |
| PUT | `/admin/feedback/{feedback_id}/review` | ✓ | Mark feedback reviewed / flag for retraining |
| GET | `/admin/verification-requests` | — | Reporters awaiting verification (limit, offset) |

---

### Campaigns Router (`/campaigns`) — Admin-relevant endpoints

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/campaigns/admin/all` | — | All campaigns including cancelled + pending_approval |
| PUT | `/campaigns/{id}/approve` | ✓ | Approve pending campaign |
| PUT | `/campaigns/{id}/reject` | ✓ | Reject pending campaign (body: `{ reason }`) |
| DELETE | `/campaigns/{id}` | ✓ | Cancel any campaign |
| GET | `/campaigns/{id}/participants` | — | List campaign participants (owner or admin) |

---

### Hotspots Router (`/hotspots`) — Admin-relevant endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/hotspots/summary` | Aggregate KPIs |
| GET | `/hotspots/` | All hotspot clusters (limit, severity filter) |
| GET | `/hotspots/{hotspot_id}` | Single report used as drill-down |

---

### Duplicates Router (`/duplicates`)

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/duplicates` | — | List duplicate pairs (status filter) |
| POST | `/duplicates/detect` | ✓ | Trigger scan algorithm |
| PUT | `/duplicates/{id}/review` | ✓ | Confirm or dismiss (body: `{ action: "confirm" | "dismiss" }`) |

---

### Model Versions Router (`/model-versions`)

| Method | Path | CSRF | Description |
|---|---|---|---|
| GET | `/model-versions` | — | List all registered model versions |
| POST | `/model-versions` | ✓ | Register new version |
| PUT | `/model-versions/{id}/activate` | ✓ | Set as active model |
| DELETE | `/model-versions/{id}` | ✓ | Delete version record |

---

## 7. Database Tables Used

| Table | What admin data is relevant |
|---|---|
| `users` | Full access — `role`, `is_suspended`, `reporter_verified`, `trust_tier`, `trust_points`, all profile fields |
| `reports` | All reports across all reporters — `status`, `is_flagged`, `flag_reason`, full detection data |
| `detections` | Linked to reports — class names, confidence scores, bounding boxes |
| `report_actions` | Per-report audit trail — `action_type`, `performed_by`, `notes` |
| `admin_logs` | Global admin action audit log — `admin_id`, `action`, `target_id`, `created_at` |
| `cleanup_tasks` | All cleanup operations — full lifecycle including `status`, `proof_photo_urls`, `confirmed_by` |
| `cleanup_campaigns` | All campaigns — including `pending_approval` ones invisible to regular users |
| `campaign_participants` | Join table for campaign membership with `reports_submitted` counter |
| `feedback` | User corrections on AI detections — `admin_reviewed`, `mark_for_retrain` |
| `duplicates` | Near-duplicate report pairs — `similarity_score`, `distance_meters`, `status` |
| `model_versions` | YOLO model registry — weights path, mAP scores, `is_active` flag |
| `analytics` | Running counters per user — `total_waste_kg`, `cleanups_completed`, `last_report_at` |
| `notifications` | Not managed directly by admin UI but writable via backend logic |

---

## 8. Known Gaps & Stubs

| Feature | Status | Location |
|---|---|---|
| No bulk actions | **Gap** — all approvals, rejections, and deletions are per-item only; no select-all or batch operations | `admin/reports/page.tsx`, `admin/users/page.tsx` |
| No auto-refresh | **Gap** — all admin pages are static snapshots; the admin must manually reload to see new data | All admin pages |
| Feedback router | **Stub** — `backend/app/routers/feedback.py` is a TODO placeholder; admin feedback endpoints are implemented inside `admin.py` directly | `backend/app/routers/feedback.py` |
| Duplicate detection algorithm | **Partial** — scan endpoint exists but the similarity algorithm's internal thresholds and matching logic are not documented | `backend/app/routers/` |
| Analytics not real-time | **Gap** — `GET /admin/analytics/overview` runs live queries on every call; no caching or pre-aggregation, which may be slow at scale | `backend/app/routers/admin.py` |
| Verification requests page | **Gap** — `GET /admin/verification-requests` backend endpoint exists but there is no dedicated frontend page for it; verification is handled inline on the Users page | `admin/users/page.tsx` |
| User search server-side | **Gap** — search by name/email is client-side only, filtering the already-loaded page of 20 users; does not search across all users | `admin/users/page.tsx` |
| Reporter suspension by admin | **Gap** — suspended reporters still appear in the reporter portal until their next API call fails; no immediate logout mechanism | `backend/app/middleware/auth.py` |
| No pagination on Duplicates page | **Gap** — all duplicate pairs are loaded in a single request with no pagination controls | `admin/duplicates/page.tsx` |
| Impact log population | **Gap** — `impact_log` table (for recording actual kg of waste collected) has no admin UI to write entries; waste stats across the platform fall back to estimates | `backend/app/routers/impact.py` |
