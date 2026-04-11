# WasteVision — Reporter Section: Complete Technical Reference

> **Last updated:** 2026-04-11  
> Covers every page, API endpoint, data flow, and system mechanic in the Reporter portal.

---

## Table of Contents

1. [Role & Access](#1-role--access)
2. [Portal Layout & Navigation](#2-portal-layout--navigation)
3. [Page-by-Page Reference](#3-page-by-page-reference)
   - 3.1 [Dashboard (Home)](#31-dashboard-home)
   - 3.2 [Submit Report](#32-submit-report)
   - 3.3 [Video Scan](#33-video-scan)
   - 3.4 [My Reports](#34-my-reports)
   - 3.5 [Hotspot Analysis](#35-hotspot-analysis)
   - 3.6 [Watch Zones](#36-watch-zones)
   - 3.7 [Live Map](#37-live-map)
   - 3.8 [Cleanup Jobs](#38-cleanup-jobs)
   - 3.9 [Campaigns](#39-campaigns)
   - 3.10 [My Impact](#310-my-impact)
   - 3.11 [Notifications](#311-notifications)
4. [How Trust Tier Works](#4-how-trust-tier-works)
5. [How Impact Stats Are Calculated](#5-how-impact-stats-are-calculated)
6. [Data Flow Diagrams](#6-data-flow-diagrams)
7. [Backend API Reference](#7-backend-api-reference)
8. [Database Tables Used](#8-database-tables-used)
9. [Known Gaps & Stubs](#9-known-gaps--stubs)

---

## 1. Role & Access

A **Reporter** is a verified field contributor (citizen, volunteer, waste worker).

| Condition | Result |
|---|---|
| Not logged in | Redirected → `/auth/login` |
| Logged in, role ≠ `reporter` | Redirected → `/admin` (if admin) or `/map` (if user) |
| Logged in, role = `reporter`, `reporter_verified = false` | Redirected → `/pending-verification` |
| Logged in, role = `reporter`, `reporter_verified = true` | Full portal access |

All of this is enforced in `frontend/src/app/reporter/layout.tsx` using the `AuthContext`.

---

## 2. Portal Layout & Navigation

The reporter portal has a **persistent left sidebar** with three sections:

### Field Work
| Link | Page |
|---|---|
| Submit Report | `/reporter/submit` |
| Video Scan | `/reporter/video-scan` |
| My Reports | `/reporter/my-reports` |

### Intelligence
| Link | Page |
|---|---|
| Hotspot Analysis | `/reporter/hotspots` |
| Watch Zones | `/reporter/watch-zones` |
| Live Map | `/reporter/map` |

### Activity
| Link | Page |
|---|---|
| Cleanup Jobs | `/reporter/cleanup` |
| Campaigns | `/reporter/campaigns` |
| My Impact | `/reporter/impact` |
| Notifications | `/reporter/notifications` |

The sidebar footer shows the reporter's name, email, and a logout button.  
The active page is highlighted with the gold accent colour (`#c8a96e`).

---

## 3. Page-by-Page Reference

---

### 3.1 Dashboard (Home)

**Route:** `/reporter`  
**File:** `frontend/src/app/reporter/page.tsx`

**What it does:**
- Shows a personalised greeting using `user.full_name` or email prefix from `AuthContext`
- Displays 4 quick-action cards linking to the most-used pages:
  - Submit Report, Live Map, Hotspot Analysis, My Reports

**API calls:** None — purely client-side using the already-loaded auth context.

---

### 3.2 Submit Report

**Route:** `/reporter/submit`  
**File:** `frontend/src/app/reporter/submit/page.tsx`

**Purpose:** Multi-step workflow to photograph waste, run AI detection, and file a geolocated report.

#### Step Flow

```
Step 1: UPLOAD
  → User selects image (click or drag-drop, max 20 MB)
  → Thumbnail preview shown
  → "Run AI Detection" button sends image to backend

Step 2: REVIEW
  → AI detection results displayed (objects found, classes, confidence)
  → Low-confidence warning shown if avg_confidence < 0.6
  → User selects severity: low / medium / high / critical
  → User optionally adds a description
  → "Submit Report" sends everything to backend

Step 3: DONE
  → Success message with report ID
  → "Submit Another Report" resets the form
```

#### Geolocation
- `navigator.geolocation.watchPosition()` starts **on page mount**
- Stops automatically when accuracy ≤ 20 m **or** after 15 seconds
- UI shows live status: `Acquiring…` → `Locked at ±X m` → `Error`
- Submit button is **disabled** if location has not been acquired
- If permission is denied, a red error banner is shown

#### API calls

| Method | Endpoint | When | Payload |
|---|---|---|---|
| POST | `/api/detect/` | After image selected | `FormData { file }` |
| POST | `/api/reports/submit` | Step 2 submit button | JSON body (see below) |

**Submit payload:**
```json
{
  "media_url": "<url returned by /detect>",
  "latitude": 12.97,
  "longitude": 77.59,
  "description": "...",
  "severity": "high",
  "total_objects": 3,
  "primary_class": "plastic_bag",
  "avg_confidence": 0.81,
  "detections": [
    { "class_name": "plastic_bag", "confidence": 0.91, "bbox_x": 0.1, "bbox_y": 0.2, "bbox_w": 0.3, "bbox_h": 0.15 }
  ]
}
```

#### What backend does on submit
1. Reverse-geocodes coordinates to a human-readable address
2. Inserts row into `reports` with `status = "approved"` (no pending/review queue)
3. Inserts detection rows into `detections` (non-fatal if this fails)
4. Creates a `map_pins` entry so the report appears on the public map (non-fatal)
5. **Awards +3 trust points** to the reporter via `trust_service.award_points()`
6. Returns `{ report_id, address }`

#### Side effects
- Report immediately visible on the public map
- Reporter's trust points increment by 3
- Trust tier may upgrade automatically

---

### 3.3 Video Scan

**Route:** `/reporter/video-scan`  
**File:** `frontend/src/app/reporter/video-scan/page.tsx`

**Purpose:** Upload drone/camera footage, extract frames, detect waste across all frames, then file a video report.

#### Flow
1. Drag-drop or select a video file (max 100 MB, MP4/MOV)
2. Configure: **Max Frames** (5–30) and **Interval** (0.5–10 sec between frames)
3. Click **Analyse Video** → `POST /api/detect/video/`
4. Results shown: frames analysed, frames with waste, object class breakdown, confidence
5. Set description + severity → **Submit Report** → `POST /api/reports/submit`

#### API calls

| Method | Endpoint | Payload |
|---|---|---|
| POST | `/api/detect/video/` | `FormData { file, max_frames, interval_sec }` |
| POST | `/api/reports/submit` | Same schema as image submit, uses `video_url` + `thumbnail_url` |

#### Result structure from video detection
```json
{
  "video_url": "...",
  "thumbnail_url": "...",
  "analysis": {
    "frames_analyzed": 10,
    "frames_with_waste": 7,
    "total_objects_across_frames": 23,
    "primary_class": "general_waste",
    "avg_confidence": 0.74,
    "class_counts": { "general_waste": 14, "plastic_bottle": 9 }
  }
}
```

#### Known issue
- Uses hardcoded fallback coordinates `(12.9716, 77.5946)` if geolocation fails

---

### 3.4 My Reports

**Route:** `/reporter/my-reports`  
**File:** `frontend/src/app/reporter/my-reports/page.tsx`

**Purpose:** View all reports you have submitted.

#### What's shown
A table with columns: Thumbnail · Location (address/city) · Severity badge · Date submitted

**No status column** — reports are auto-approved on submit, so there is no pending/approved concept shown to reporters.

#### API calls

| Method | Endpoint |
|---|---|
| GET | `/api/reports/my/list?limit=50` |

Returns: `{ reports: [...], count }` — filtered to only the authenticated reporter's reports.

---

### 3.5 Hotspot Analysis

**Route:** `/reporter/hotspots`  
**File:** `frontend/src/app/reporter/hotspots/page.tsx`

**Purpose:** View geographically clustered waste concentration areas.

#### What's shown
- Summary stats: total reports, critical count, high count, class breakdown
- Grid of hotspot cards with: severity badge, report count, dominant waste class, latest report date, class pills, address

#### Filters
Tabs: **All** / **Critical** / **High** / **Medium** / **Low** — filters by `worst_severity`

#### API calls

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/hotspots?severity=X&limit=50` | List of hotspots |
| GET | `/api/hotspots/summary` | Aggregate stats |

#### Hotspot data structure
```json
{
  "id": "...",
  "latitude": 12.97,
  "longitude": 77.59,
  "report_count": 8,
  "total_objects": 34,
  "worst_severity": "high",
  "dominant_class": "plastic_bag",
  "class_breakdown": { "plastic_bag": 20, "general_waste": 14 },
  "address": "...",
  "city": "...",
  "latest_report": "2026-04-10T08:00:00Z",
  "thumbnail_url": "..."
}
```

---

### 3.6 Watch Zones

**Route:** `/reporter/watch-zones`  
**File:** `frontend/src/app/reporter/watch-zones/page.tsx`

**Purpose:** Create named geographic zones you want to monitor for waste activity.

#### What's shown
Cards for each zone: name, status (active/paused), coordinates, radius, report count, creation date, edit/delete/toggle buttons.

#### Actions
| Action | API call |
|---|---|
| Load zones | `GET /api/watch-zones` |
| Create zone | `POST /api/watch-zones` |
| Edit zone | `PUT /api/watch-zones/{id}` |
| Toggle active/paused | `PUT /api/watch-zones/{id}` with `{ is_active: bool }` |
| Delete zone | `DELETE /api/watch-zones/{id}` |

#### Form fields
- **Name** (required)
- **Latitude / Longitude** (required) — "Use My Location" button auto-fills from `navigator.geolocation`
- **Radius** — dropdown: 200 m / 500 m / 1 km / 2 km / 5 km / 10 km
- **Notes** (optional)

---

### 3.7 Live Map

**Route:** `/reporter/map`  
**File:** `frontend/src/app/reporter/map/page.tsx`

**Purpose:** Interactive map showing all geotagged waste reports as pins.

Uses the shared `MapViewer` component loaded dynamically with `{ ssr: false }` because Leaflet requires `window`. The map data is fetched by `MapViewer` itself via `GET /api/map/pins`.

---

### 3.8 Cleanup Jobs

**Route:** `/reporter/cleanup`  
**File:** `frontend/src/app/reporter/cleanup/page.tsx`

**Purpose:** Reporters **create** cleanup tasks. Users complete them in the field and submit proof photos. The reporter reviews and confirms or rejects.

> Admin has **no authority** to create or manage cleanup tasks.

#### Task status lifecycle

```
[Reporter creates task]
        │
      open  ─────────────────────────────── [Reporter cancels] ──→ cancelled
        │
  [First user submits proof photo]
        │
  proof_submitted  (locked — no other user can submit)
        │
  [Reporter reviews proof]
        ├── Confirm → completed  (reporter gets +5 trust points)
        └── Reject  → open again (proof cleared, task unlocked for resubmission)
```

#### Reporter actions

| Action | API call | CSRF |
|---|---|---|
| Load own tasks | `GET /api/cleanup/my?limit=100` | No |
| Create new task | `POST /api/cleanup` | Yes |
| Edit task (open only) | `PUT /api/cleanup/{id}` | Yes |
| Cancel task | `PUT /api/cleanup/{id}/cancel` | Yes |
| Confirm proof | `PUT /api/cleanup/{id}/confirm` | Yes |
| Reject proof | `PUT /api/cleanup/{id}/reject` | Yes |

#### Create task fields
- **Title** (required)
- **Description**
- **Location name** (human-readable place)
- **Latitude / Longitude** (or "Use My Location")
- **Priority** — low / medium / high / critical

#### What backend does on confirm
1. Sets `status = "completed"`, `confirmed_by`, `confirmed_at`
2. **Awards +5 trust points** to the reporter via `trust_service.award_points()`
3. Trust tier recalculates automatically

#### Reporter portal tabs
- **All Tasks** — everything
- **Open** — awaiting user action
- **Needs Review** — proof submitted, awaiting reporter decision (badge count shown)
- **Completed** — confirmed done

#### Proof review modal
Shows:
- Submitter name and time submitted
- Proof photo (only visible to the reporter who created the task)
- Confirm / Reject buttons
- Optional rejection reason input

---

### User-Facing Cleanups Page

**Route:** `/cleanup`  
**File:** `frontend/src/app/cleanup/page.tsx`  
**Access:** All authenticated users (user / reporter / admin)  
**Navbar:** "Cleanups" link shown to all logged-in users

#### What users see

**Open Tasks tab:**
- All tasks with `status = "open"` from any reporter
- Filter by priority (All / Critical / High / Medium / Low)
- Each card shows: title, location, description, priority badge, map link
- "Submit Proof of Cleanup" button on each card

**My Submissions tab:**
- Tasks where this user submitted proof
- Shows current status: **Under Review** or **Confirmed Complete**
- Shows their proof photo and confirmation date

#### User flow

1. User sees open tasks in the "Cleanups" page
2. Clicks **Submit Proof of Cleanup** on a task
3. Modal opens — user pastes a public photo URL showing the cleaned area
4. On submit: `PUT /api/cleanup/{id}/submit-proof`
5. Task locks to `proof_submitted` — **no other user can submit** while it's under review
6. User's submission appears in "My Submissions" tab with "Under Review" status
7. Reporter reviews and confirms or rejects:
   - **Confirm** → task becomes "Confirmed Complete" in user's view
   - **Reject** → task reopens, user sees rejection reason, can resubmit (or another user can)

#### Business rules
- Only `open` tasks accept proof submissions
- The **reporter who created the task** is the only one who can review the proof
- The reporter **cannot submit proof** for their own task
- Once `proof_submitted`, the task is locked — no other user can submit until rejected or confirmed

---

### 3.9 Campaigns

**Route:** `/reporter/campaigns`  
**File:** `frontend/src/app/reporter/campaigns/page.tsx`

**Purpose:** Discover, join, and run community cleanup campaigns.

#### Tabs
**All Campaigns** / **Active** / **Upcoming** / **My Campaigns** / **Past**

#### Campaign card shows
- Banner image (or gradient fallback)
- Name, description, area name
- Status badge: upcoming / active / completed / cancelled
- Participant count, report count
- Time remaining or start/end dates
- Action buttons based on your relationship to the campaign

#### Actions

| Action | Who can do it | API call |
|---|---|---|
| Browse campaigns | Anyone | `GET /api/campaigns?status=X` |
| View my campaigns | Creator | `GET /api/campaigns/mine` |
| Join campaign | Any authenticated user (not creator) | `POST /api/campaigns/{id}/join` |
| Leave campaign | Participant (before active) | `DELETE /api/campaigns/{id}/leave` |
| Create campaign | Reporter / Admin | `POST /api/campaigns` |
| Edit campaign | Creator / Admin | `PUT /api/campaigns/{id}` |
| Close campaign | Creator / Admin | `PUT /api/campaigns/{id}/close` |
| Approve campaign | Admin only | `PUT /api/campaigns/{id}/approve` |
| Reject campaign | Admin only | `PUT /api/campaigns/{id}/reject` |
| View leaderboard | Anyone | `GET /api/campaigns/{id}/leaderboard` |
| View participants | Creator / Admin | `GET /api/campaigns/{id}/participants` |

#### Create campaign form fields
- Name (required, 1–200 chars)
- Description
- Area name
- Banner URL
- Start date + End date (end must be after start)

#### Admin Approval Workflow

When a reporter creates a campaign, it is set to `pending_approval` status and is NOT visible to regular users until an admin approves it.

- The reporter can see their own pending campaigns in "My Campaigns" tab
- The admin sees pending campaigns in `/admin/campaigns` with "Approve" and "Reject" buttons
- On approval: campaign becomes `upcoming` or `active` based on current time vs. dates
- On rejection: campaign is cancelled with a reason shown to the reporter
- Approved campaigns are visible to all authenticated users (reporters AND regular users/members)

#### Campaign status auto-sync
Status is automatically updated on each API call based on current time:
- `upcoming` → `active` when `starts_at ≤ now`
- `active` → `completed` when `ends_at < now`
- `pending_approval` campaigns are **never** auto-activated — they require explicit admin approval

#### Business rules
- You **cannot leave** a campaign once it is `active`
- You **cannot join** a `completed`, `cancelled`, or `pending_approval` campaign
- You **cannot edit** a `completed` campaign
- You **cannot join your own** campaign

---

### 3.10 My Impact

**Route:** `/reporter/impact`  
**File:** `frontend/src/app/reporter/impact/page.tsx`

**Purpose:** Show your personal environmental contribution metrics.

#### Stats displayed

| Metric | How it's calculated |
|---|---|
| Waste Removed (kg) | Sum of `estimated_waste_kg` from linked reports of your completed cleanup tasks. Falls back to `analytics.total_waste_kg` if zero. If `impact_log` has entries for you, those are used instead. |
| CO₂ Saved (kg) | `waste_kg × 6` |
| Plastic Bottles Diverted | `waste_kg ÷ 0.025` (each bottle ≈ 25 g) |
| Cleanups Done | Count of your `cleanup_tasks` with `status = "completed"` |
| Reports Filed | Count of all reports where `reporter_id = you` |

#### Trust Tier card
Shows your current tier badge and a progress bar toward the next tier. See [Section 4](#4-how-trust-tier-works) for full details.

#### Monthly Activity chart
Bar chart of the last 12 months showing how many cleanups you completed each month.

#### Recent Completed Cleanups
List of your last 10 completed cleanup tasks with address, priority, estimated waste, and completion date.

#### API call
`GET /api/impact/me` — returns all of the above in one response.

---

### 3.11 Notifications

**Route:** `/reporter/notifications`  
**File:** `frontend/src/app/reporter/notifications/page.tsx`

**Status:** UI not yet built — the backend endpoints exist but the frontend page is a stub.

#### Backend endpoints (ready, not yet connected to UI)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/notifications` | Fetch inbox (newest first, unread count included) |
| PUT | `/api/notifications/read-all` | Mark all as read |
| PUT | `/api/notifications/{id}/read` | Mark single notification as read |

#### Notification types that will appear
- `cleanup_assigned` — An admin assigned you a cleanup task
- `report_approved` — (reserved for admin-reviewed flows)
- `hotspot_alert` — New hotspot near one of your watch zones
- `system_announcement` — Platform-wide message from admin

---

## 4. How Trust Tier Works

Trust points are the **only** mechanism for tier progression. There is no manual approval or admin override.

### Points earned

| Event | Points |
|---|---|
| Report submitted | **+3** |
| Cleanup task completed | **+5** |

### Tier thresholds

| Tier | Points required |
|---|---|
| Bronze | 0 – 9 |
| Silver | 10 – 29 |
| Gold | 30 – 99 |
| Verified | 100+ |

### How it works technically

1. Reporter submits a report → `reports.py` calls `trust_service.award_points(user_id, "report_submitted")`
2. Reporter completes a cleanup → `cleanup.py` calls `trust_service.award_points(user_id, "cleanup_completed")`
3. `trust_service.award_points()` reads current `trust_points` from `users` table, adds the new points, recalculates tier, and writes both back atomically
4. On the next page load of `/reporter/impact`, the `GET /impact/me` call reads the updated `trust_tier` and `trust_points` from `users`

### Example progression

A reporter who submits 2 reports and completes 1 cleanup has:
- `2 × 3 = 6` (reports) + `1 × 5 = 5` (cleanup) = **11 points → Silver tier**

A reporter who completes 6 cleanups has:
- `6 × 5 = 30 points → Gold tier`

### How tier shows on the Impact page

The Trust Tier card shows:
- Current tier badge (Bronze / Silver / Gold / Verified) with matching colour
- Total trust points
- Progress bar showing `current_points / next_tier_threshold`
- For Verified tier: "Maximum trust tier achieved" (no progress bar)

---

## 5. How Impact Stats Are Calculated

### Waste Removed (kg)

The system uses a priority waterfall:

```
1. If impact_log has entries for this reporter
   → sum(impact_log.waste_kg) for reporter_id = you

2. Else: sum estimated_waste_kg from reports linked to your completed cleanup tasks
   (cleanup_tasks JOIN reports ON cleanup_tasks.report_id = reports.id
    WHERE cleanup_tasks.assigned_to = you AND status = 'completed')

3. Else: analytics.total_waste_kg for your user row (admin-maintained counter)
```

`impact_log` is the most accurate source — it is written by admins when they record the actual waste collected during a cleanup. Until admins start using it, the system estimates from `estimated_waste_kg` on linked reports.

### CO₂ Saved

```
co2_saved_kg = total_waste_kg × 6
```

Based on the widely used estimate that 1 kg of plastic waste, if landfilled/burned, generates ~6 kg CO₂ equivalent.

### Plastic Bottles Diverted

```
bottles = total_waste_kg ÷ 0.025
```

Average PET plastic bottle weighs ~25 g.

### Reports Filed

Simple count query: `SELECT COUNT(*) FROM reports WHERE reporter_id = you`

### Cleanups Done

`SELECT COUNT(*) FROM cleanup_tasks WHERE assigned_to = you AND status = 'completed'`

---

## 6. Data Flow Diagrams

### Report Submission

```
Reporter uploads image
        │
        ▼
POST /api/detect/           ← YOLO model runs inference
        │
   returns image_url,
   detections, confidence
        │
        ▼
Reporter reviews, sets severity
        │
        ▼
POST /api/reports/submit
        │
        ├─→ INSERT reports (status="approved")
        ├─→ INSERT detections (non-fatal)
        ├─→ INSERT map_pins  (non-fatal)
        └─→ award_points(+3) → UPDATE users.trust_points + trust_tier
```

### Cleanup Completion

```
Admin creates cleanup_task linked to a hotspot/report
        │
        ▼
Reporter sees task on /reporter/cleanup
        │
        ▼
PUT /api/cleanup/{id}/accept
        │
        └─→ UPDATE cleanup_tasks SET status='in_progress'
        │
        ▼
Reporter does the cleanup in the field
        │
        ▼
PUT /api/cleanup/{id}/complete  { proof_image: "..." }
        │
        ├─→ UPDATE cleanup_tasks SET status='completed', completed_at=now
        ├─→ UPDATE analytics.cleanups_completed += 1
        └─→ award_points(+5) → UPDATE users.trust_points + trust_tier
```

### Campaign Flow

```
Reporter creates campaign (POST /api/campaigns)
        │  → status = "pending_approval" (not visible to other users yet)
        │
        ▼
Admin reviews pending campaign
        ├── Approve → PUT /api/campaigns/{id}/approve
        │     → status = "upcoming" or "active" based on dates
        │     → approved_by, approved_at recorded
        │
        └── Reject  → PUT /api/campaigns/{id}/reject  { reason: "..." }
              → status = "cancelled", rejection_reason stored
        │
        ▼ (on approval)
Other users join (POST /api/campaigns/{id}/join)
        │  → INSERT campaign_participants
        │  → UPDATE cleanup_campaigns.total_participants += 1
        │
        ▼
Campaign goes active (auto, time-based)
        │
        ▼
Participants submit reports, complete cleanups
        │
        ▼
Campaign ends / owner closes it
        │  PUT /api/campaigns/{id}/close
        │  → status = "completed"
        │  → aggregates total_reports, total_participants
```

---

## 7. Backend API Reference

### Reports Router (`/reports`)

| Method | Path | Auth | CSRF | Description |
|---|---|---|---|---|
| POST | `/reports/submit` | Reporter/Admin | ✓ | Submit report + detections |
| GET | `/reports/` | Public | — | List all approved reports |
| GET | `/reports/{id}` | Public | — | Single approved report |
| GET | `/reports/my/list` | Reporter | — | Reporter's own reports |
| GET | `/reports/my/{id}` | Reporter | — | Reporter's single report |
| PUT | `/reports/my/{id}` | Reporter | ✓ | Edit own report |
| DELETE | `/reports/my/{id}` | Reporter | ✓ | Delete own report |

### Cleanup Router (`/cleanup`)

| Method | Path | Auth | CSRF | Description |
|---|---|---|---|---|
| GET | `/cleanup` | Auth | — | All open tasks (user-facing) |
| GET | `/cleanup/my` | Reporter | — | Reporter's own created tasks |
| GET | `/cleanup/submitted` | Auth | — | Tasks where user submitted proof |
| GET | `/cleanup/{id}` | Auth | — | Single task detail |
| POST | `/cleanup` | Reporter | ✓ | Create new task |
| PUT | `/cleanup/{id}` | Reporter | ✓ | Edit own open task |
| PUT | `/cleanup/{id}/cancel` | Reporter | ✓ | Cancel own task |
| PUT | `/cleanup/{id}/submit-proof` | Auth | ✓ | User submits proof photo URL |
| PUT | `/cleanup/{id}/confirm` | Reporter | ✓ | Confirm proof → completed |
| PUT | `/cleanup/{id}/reject` | Reporter | ✓ | Reject proof → reopen task |

### Campaigns Router (`/campaigns`)

| Method | Path | Auth | CSRF | Description |
|---|---|---|---|---|
| GET | `/campaigns` | Auth | — | Browse all campaigns |
| GET | `/campaigns/mine` | Auth | — | Your created campaigns |
| GET | `/campaigns/{id}` | Auth | — | Single campaign |
| GET | `/campaigns/{id}/leaderboard` | Public | — | Top participants |
| POST | `/campaigns/{id}/join` | Auth | ✓ | Join campaign |
| DELETE | `/campaigns/{id}/leave` | Auth | ✓ | Leave campaign |
| POST | `/campaigns` | Reporter/Admin | ✓ | Create campaign |
| PUT | `/campaigns/{id}` | Reporter/Admin | ✓ | Edit campaign |
| PUT | `/campaigns/{id}/close` | Reporter/Admin | ✓ | Close campaign |
| PUT | `/campaigns/{id}/approve` | Admin | ✓ | Approve pending campaign |
| PUT | `/campaigns/{id}/reject` | Admin | ✓ | Reject pending campaign (with reason) |
| GET | `/campaigns/{id}/participants` | Owner/Admin | — | List participants |

### Notifications Router (`/notifications`)

| Method | Path | Auth | CSRF | Description |
|---|---|---|---|---|
| GET | `/notifications` | Auth | — | Your inbox |
| PUT | `/notifications/read-all` | Auth | ✓ | Mark all read |
| PUT | `/notifications/{id}/read` | Auth | ✓ | Mark one read |

### Impact Router (`/impact`)

| Method | Path | Auth | CSRF | Description |
|---|---|---|---|---|
| GET | `/impact/me` | Reporter/Admin | — | Your personal impact stats |
| GET | `/impact` | Public | — | Platform-wide totals |

---

## 8. Database Tables Used

| Table | What reporter data is stored |
|---|---|
| `users` | `role`, `trust_tier`, `trust_points`, `reporter_verified`, profile fields |
| `reports` | Every waste report — `reporter_id`, coordinates, severity, detections |
| `detections` | AI detection rows per report — class, confidence, bounding boxes |
| `map_pins` | One pin per report — feeds the public map |
| `cleanup_tasks` | Assigned cleanup jobs — `assigned_to`, status, priority, proof_image |
| `analytics` | Running counters — `cleanups_completed`, `total_waste_kg` |
| `impact_log` | Actual waste weights when admins record cleanup results |
| `cleanup_campaigns` | Campaigns created or joined |
| `campaign_participants` | Join table for campaign membership |
| `watch_zones` | Reporter's personal monitoring zones |
| `notifications` | Inbox items (unread count, messages) |

---

## 9. Known Gaps & Stubs

| Feature | Status | Location |
|---|---|---|
| Notifications UI | **Stub** — backend ready, frontend not built | `reporter/notifications/page.tsx` |
| Video Scan reporter_id | **Bug** — hardcoded as all-zeros UUID instead of real user ID | `reporter/video-scan/page.tsx` |
| Video Scan geolocation | **Bug** — hardcoded fallback coordinates (Bangalore) | `reporter/video-scan/page.tsx` |
| `impact_log` population | **Gap** — only filled when admins manually enter cleanup results; waste stats fall back to estimates until then | `backend/app/routers/impact.py` |
| Notifications page UI | **Not built** — shows placeholder text | `reporter/notifications/page.tsx` |
| Campaign report linking | **Gap** — reports submitted during a campaign are not auto-linked to that campaign (no `campaign_id` field on reports) | `backend/app/routers/reports.py` |
