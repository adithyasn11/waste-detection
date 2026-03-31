# WasteVision AI — Complete System Documentation

> **Version:** 4.0 (Real-World Feature Complete)
> **Last Updated:** 2026-03-31
> **Status:** MVP Functional · Full Role System Designed · Production Tables Added · Real-World Systems Designed

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [System Architecture](#2-system-architecture)
3. [Technology Stack](#3-technology-stack)
4. [Three-Role System](#4-three-role-system)
   - 4.1 [Admin](#41-admin)
   - 4.2 [Reporter](#42-reporter)
   - 4.3 [User](#43-user)
5. [Database Design](#5-database-design)
   - 5.1 [Entity Relationship Diagram](#51-entity-relationship-diagram)
   - 5.2 [Core Tables](#52-core-tables)
   - 5.3 [Production Tables](#53-production-tables)
   - 5.4 [Storage Buckets](#54-supabase-storage-buckets)
   - 5.5 [Database Triggers](#55-database-triggers)
   - 5.6 [Row Level Security](#56-row-level-security)
6. [API Reference](#6-api-reference)
7. [Frontend Pages & Components](#7-frontend-pages--components)
8. [ML Model & Detection Pipeline](#8-ml-model--detection-pipeline)
9. [Map System](#9-map-system)
10. [Notification System](#10-notification-system)
11. [Authentication & Authorization](#11-authentication--authorization)
12. [File Storage Architecture](#12-file-storage-architecture)
13. [Security Design](#13-security-design)
14. [Data Flow Diagrams](#14-data-flow-diagrams)
15. [Dataset & Training](#15-dataset--training)
16. [Configuration Reference](#16-configuration-reference)
17. [Development Setup](#17-development-setup)
18. [Deployment Architecture](#18-deployment-architecture)
19. [Known Limitations & Roadmap](#19-known-limitations--roadmap)
20. [Glossary](#20-glossary)
21. [Real-World Feature Systems](#21-real-world-feature-systems)
    - 21.1 [Report Comments](#211-report-comments)
    - 21.2 [Watch Zones](#212-watch-zones)
    - 21.3 [Reporter Trust Tiers & Badges](#213-reporter-trust-tiers--badges)
    - 21.4 [Cleanup Campaigns](#214-cleanup-campaigns)
    - 21.5 [Environmental Impact Log](#215-environmental-impact-log)
    - 21.6 [Duplicate Report Detection](#216-duplicate-report-detection)

---

## 1. Project Overview

**WasteVision AI** is an end-to-end, AI-powered waste detection and environmental reporting platform. Citizens, field personnel, and volunteers (called **Reporters**) upload images or videos of waste-affected areas. A custom-trained YOLOv8m deep learning model automatically analyzes the media, identifies waste categories, and plots the findings on a live interactive map. The system automatically aggregates nearby reports into **pollution hotspots**, triggers **cleanup requests** to waste management teams, notifies all stakeholders through a real-time **notification engine**, and continuously improves the AI model through community **feedback** — all tracked across versioned **model releases**.

Admins oversee the platform, approve or reject submissions, manage cleanup operations, and monitor system health. Users browse the live map and contribute by flagging incorrect AI detections.

### Mission

> Enable community-driven waste monitoring by combining computer vision, geolocation, role-based collaboration, automated operational workflows, and measurable environmental impact tracking — so waste problems are found faster, reported accurately, cleaned up efficiently, and the planet actually benefits.

### Core Capabilities

| Capability | Status |
|---|---|
| Image-based waste detection (3 classes) | Implemented |
| Confidence scoring & visual breakdown | Implemented |
| Static image serving after detection | Implemented |
| Interactive map with plotted detections | Designed |
| Three-role access control (Admin / Reporter / User) | Designed |
| Detection history persistence (Supabase) | Scaffolded |
| Video upload & frame-by-frame analysis | Designed |
| Admin dashboard with analytics | Designed |
| Reporter submission workflow | Designed |
| User map browsing | Designed |
| **Pollution hotspot auto-detection** | **Designed** |
| **Cleanup request management & assignment** | **Designed** |
| **Real-time notification engine** | **Designed** |
| **ML model version tracking & switching** | **Designed** |
| **Community feedback & active learning loop** | **Designed** |
| **Report comment threads** | **Designed** |
| **Geographic watch zones (area subscriptions)** | **Designed** |
| **Reporter trust tiers & auto-approval** | **Designed** |
| **Community cleanup campaigns with participation** | **Designed** |
| **Environmental impact tracking (kg removed, CO₂)** | **Designed** |
| **Duplicate report detection & merging** | **Designed** |

---

## 2. System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                            CLIENT LAYER                                 │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌─────────────────────────────┐   │
│  │  Admin UI    │  │ Reporter UI  │  │       User / Map UI         │   │
│  │  /admin      │  │  /submit     │  │  /map  /browse  /hotspots   │   │
│  └──────┬───────┘  └──────┬───────┘  └───────────────┬─────────────┘   │
│         └─────────────────┼──────────────────────────┘                 │
│                           │   Next.js 16 (React 19) · TypeScript        │
└───────────────────────────┼─────────────────────────────────────────────┘
                            │  HTTPS / WebSocket (notifications)
┌───────────────────────────▼─────────────────────────────────────────────┐
│                          API GATEWAY LAYER                              │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                    FastAPI  (Python 3.10+)                       │   │
│  │                    Uvicorn ASGI  ·  Port 8000                    │   │
│  │                                                                  │   │
│  │  POST /detect            POST /report/submit                     │   │
│  │  GET  /reports           GET  /reports/{id}                      │   │
│  │  GET  /map/pins          GET  /map/hotspots                      │   │
│  │  POST /auth/signup       POST /auth/login                        │   │
│  │  GET  /admin/stats       DELETE /admin/users/{id}                │   │
│  │  GET  /notifications     PUT  /feedback                          │   │
│  │  GET  /cleanup           PUT  /admin/model/activate              │   │
│  └────────────────┬─────────────────────────┬────────────────────┘    │
│                   │                         │                          │
│  ┌────────────────▼──────────┐  ┌───────────▼───────────────────────┐  │
│  │   ML Inference Engine     │  │   Authentication Middleware        │  │
│  │   YOLOv8m  (155 MB)       │  │   JWT  ·  RBAC  ·  Supabase Auth  │  │
│  │   PyTorch  ·  CUDA/CPU    │  └───────────────────────────────────┘  │
│  │   Model Version Manager   │                                         │
│  └───────────────────────────┘                                         │
└──────────────────────────────────────────────┬──────────────────────────┘
                                               │
┌──────────────────────────────────────────────▼──────────────────────────┐
│                            DATA LAYER                                   │
│                                                                         │
│  ┌────────────────────────────────────────┐  ┌────────────────────────┐ │
│  │          Supabase  PostgreSQL          │  │   Supabase Storage     │ │
│  │                                        │  │                        │ │
│  │  Core Tables:                          │  │  bucket: waste-media   │ │
│  │    users · reports · detections        │  │  /images/{uuid}.jpg    │ │
│  │    map_pins · analytics                │  │  /videos/{uuid}.mp4    │ │
│  │                                        │  │  /thumbnails/{uuid}    │ │
│  │  Production Tables:                    │  │  /models/{version}.pt  │ │
│  │    pollution_hotspots                  │  │                        │ │
│  │    cleanup_requests                    │  └────────────────────────┘ │
│  │    notifications                       │                             │
│  │    model_versions                      │                             │
│  │    feedback                            │                             │
│  └────────────────────────────────────────┘                             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Module Dependency Map

```
frontend/
├── app/
│   ├── page.tsx                  ←── /           Quick detect (Reporter)
│   ├── about/page.tsx            ←── /about
│   ├── history/page.tsx          ←── /history    (User & Reporter)
│   ├── map/page.tsx              ←── /map        Public map with pins & hotspots  [planned]
│   ├── hotspots/page.tsx         ←── /hotspots   Hotspot list & detail            [planned]
│   ├── cleanup/page.tsx          ←── /cleanup    Cleanup requests tracker         [planned]
│   ├── stats/page.tsx            ←── /stats      Public platform statistics       [planned]
│   ├── submit/page.tsx           ←── /submit     Multi-step report form           [planned]
│   ├── my-reports/page.tsx       ←── /my-reports Reporter's own submissions       [planned]
│   ├── notifications/page.tsx    ←── /notifications  Notification inbox           [planned]
│   ├── feedback/[id]/page.tsx    ←── /feedback/[id]  Detection feedback form      [planned]
│   ├── models/page.tsx           ←── /models     Public model version history     [planned]
│   ├── profile/page.tsx          ←── /profile    Account settings                 [planned]
│   ├── admin/
│   │   ├── page.tsx              ←── /admin          Dashboard                    [planned]
│   │   ├── reports/page.tsx      ←── /admin/reports  Report review queue          [planned]
│   │   ├── users/page.tsx        ←── /admin/users    User management              [planned]
│   │   ├── hotspots/page.tsx     ←── /admin/hotspots Hotspot management           [planned]
│   │   ├── cleanup/page.tsx      ←── /admin/cleanup  Cleanup assignment           [planned]
│   │   ├── feedback/page.tsx     ←── /admin/feedback Feedback review panel        [planned]
│   │   ├── models/page.tsx       ←── /admin/models   Model version control        [planned]
│   │   └── analytics/page.tsx    ←── /admin/analytics Full charts                 [planned]
│   └── auth/
│       ├── login/page.tsx        ←── /auth/login
│       └── signup/page.tsx       ←── /auth/signup
└── components/
    ├── Navbar.tsx                  (existing)
    ├── NotificationBell.tsx        Unread count badge + dropdown         [planned]
    ├── MapView.tsx                 Leaflet map with pins/hotspots        [planned]
    ├── HotspotMarker.tsx           Hotspot zone circle overlay           [planned]
    ├── CleanupBadge.tsx            Cleanup status chip                   [planned]
    ├── FeedbackForm.tsx            Correct/incorrect detection form      [planned]
    ├── ModelVersionCard.tsx        Model metrics display card            [planned]
    ├── ReportCard.tsx              Report summary card                   [planned]
    ├── DetectionBadge.tsx          Class + confidence pill               [planned]
    └── AdminTable.tsx              Generic sortable admin data table     [planned]

backend/
├── main.py                        App entry, mounts all routers
└── app/
    ├── routers/
    │   ├── detect.py              POST /detect
    │   ├── reports.py             Reporter submission endpoints
    │   ├── map.py                 Map pins, hotspots, heatmap
    │   ├── hotspots.py            Pollution hotspot endpoints            [planned]
    │   ├── cleanup.py             Cleanup request endpoints              [planned]
    │   ├── notifications.py       Notification CRUD + WebSocket          [planned]
    │   ├── feedback.py            Detection feedback endpoints           [planned]
    │   ├── model_versions.py      Model version management              [planned]
    │   ├── comments.py            Report comment CRUD                    [planned]
    │   ├── watch_zones.py         Watch zone CRUD + zone check           [planned]
    │   ├── campaigns.py           Cleanup campaign lifecycle             [planned]
    │   ├── impact.py              Impact log + stats endpoints           [planned]
    │   ├── trust.py               Reporter trust tier + badges           [planned]
    │   ├── duplicates.py          Duplicate detection + merge            [planned]
    │   ├── admin.py               Admin-only endpoints
    │   └── auth.py                Auth endpoints
    ├── services/
    │   ├── yolo_service.py        ML inference logic
    │   ├── hotspot_service.py     Hotspot aggregation algorithm         [planned]
    │   ├── notification_service.py  Push + in-app notifications         [planned]
    │   ├── duplicate_service.py   PostGIS proximity duplicate check     [planned]
    │   ├── trust_service.py       Trust point awards + tier recalc      [planned]
    │   ├── impact_service.py      Impact log writes + view refresh      [planned]
    │   ├── campaign_service.py    Campaign area check + report linking  [planned]
    │   ├── watch_zone_service.py  PostGIS polygon containment check     [planned]
    │   ├── storage_service.py     Upload to Supabase storage
    │   └── geocode_service.py     Reverse geocoding (lat/lng → address)
    ├── models/
    │   ├── user.py                Pydantic user schemas
    │   ├── report.py              Pydantic report schemas
    │   ├── detection.py           Pydantic detection schemas
    │   ├── hotspot.py             Pydantic hotspot schemas              [planned]
    │   ├── cleanup.py             Pydantic cleanup schemas              [planned]
    │   ├── notification.py        Pydantic notification schemas         [planned]
    │   ├── feedback.py            Pydantic feedback schemas             [planned]
    │   └── model_version.py       Pydantic model version schemas       [planned]
    ├── middleware/
    │   └── auth.py                JWT verification, RBAC guards
    └── supabase_client.py         Supabase SDK singleton instance
```

---

## 3. Technology Stack

### Backend

| Technology | Version | Purpose |
|---|---|---|
| Python | 3.10+ | Core runtime |
| FastAPI | 0.128.5 | ASGI web framework |
| Uvicorn | 0.40.0 | ASGI server (port 8000) |
| Ultralytics | 8.4.12 | YOLOv8 object detection |
| PyTorch | 2.10.0 | Deep learning inference |
| TorchVision | 0.25.0 | Image transformations |
| OpenCV | 4.13.0 | Image I/O and video frame extraction |
| Pillow | 12.1.0 | Additional image format support |
| NumPy | 2.2.6 | Numerical array operations |
| SciPy | 1.15.3 | Spatial clustering for hotspot detection |
| Supabase SDK | 2.27.3 | Database, Auth, and Storage (BaaS) |
| python-dotenv | 1.2.1 | Environment variable loading |
| python-jose | — | JWT encoding / decoding |
| passlib | — | Password hashing |
| python-multipart | — | Multipart file upload handling |
| websockets | — | Real-time notification delivery |
| slowapi | — | Rate limiting middleware |

### Frontend

| Technology | Version | Purpose |
|---|---|---|
| Next.js | 16.2.0 | React framework (App Router) |
| React | 19.2.4 | UI component model |
| TypeScript | 5+ | Type safety |
| CSS Modules | — | Scoped component styling |
| Tailwind CSS | 4 | Utility-first styling |
| Leaflet.js | — | Interactive map with pins and hotspot overlays |
| Inter (Google Fonts) | — | Typography |

### Infrastructure & Tooling

| Technology | Purpose |
|---|---|
| Supabase Cloud | PostgreSQL + Auth + Object Storage |
| PostGIS | Spatial queries — hotspot bounding boxes, radius filtering |
| Roboflow | Dataset annotation and export |
| Git | Version control |
| Node.js (run-dev.js) | Cross-platform dual-server launcher |

---

## 4. Three-Role System

Every registered account belongs to exactly one role. Role assignment is stored in the `users` table and enforced by FastAPI middleware on every protected route.

```
ROLES
├── admin       → Full system control, cleanup assignment, model management
├── reporter    → Upload media, submit geolocated reports, receive notifications
└── user        → Browse map, view hotspots, submit feedback on detections
```

---

### 4.1 Admin

**Definition:** The administrator has unrestricted access to all system resources. Admins approve or reject Reporter submissions, manage pollution hotspots, assign and track cleanup requests, register new model versions, review community feedback for model retraining, and monitor all platform analytics.

**How an Admin is created:** Admins are not self-registered. An initial seed admin is created directly in the database. Subsequent admins are promoted by an existing admin via the user management panel.

#### Admin Capabilities

| Area | Action | Description |
|---|---|---|
| **User Management** | View all users | See every registered account with role, join date, and activity summary |
| | Change user role | Promote User → Reporter, or demote Reporter → User |
| | Suspend / unsuspend user | Temporarily disable account access |
| | Delete user | Permanently remove account and all associated data |
| | View user reports | See all submissions by a specific user |
| **Report Management** | View all reports | See every submitted report regardless of status |
| | Approve report | Move report `pending` → `approved`; auto-creates map pin and recalculates nearby hotspot |
| | Reject report | Move report to `rejected` with a written rejection reason |
| | Delete report | Permanently remove report and its media from Supabase Storage |
| | Flag report | Mark a report for further review before deciding |
| | Edit report metadata | Correct location, severity, or description before approval |
| **Hotspot Management** | View all hotspots | See auto-detected pollution hotspot zones with severity scores |
| | View hotspot reports | See every report that contributed to a specific hotspot |
| | Recalculate hotspot | Manually trigger hotspot recalculation for a region |
| | Dismiss hotspot | Remove a hotspot that is no longer relevant |
| **Cleanup Management** | Create cleanup request | Generate a cleanup task linked to a hotspot |
| | Assign cleanup | Assign a cleanup request to a specific Reporter (field worker) |
| | Set priority | Mark request as low / medium / high / critical |
| | Update status | Move request through: pending → in_progress → completed / cancelled |
| | View all cleanups | See full list of cleanup requests with status and assignees |
| **Model Management** | Register new model version | Upload a new `.pt` file and record mAP metrics |
| | Activate model version | Switch the live inference engine to a specific registered model |
| | Compare versions | Side-by-side mAP50 / mAP50-95 comparison across all versions |
| | View model history | Full changelog of all registered model versions |
| **Feedback Review** | View all feedback | See community corrections on AI detection accuracy |
| | Mark for retraining | Flag feedback-confirmed misclassifications for dataset curation |
| | Export feedback data | Download feedback records for model retraining |
| **Notifications** | Send system announcement | Broadcast a message to all users |
| | Send targeted notification | Send a message to a specific user |
| | View notification history | See all sent notifications and their read status |
| **Comment Moderation** | View all comments | See every comment across all reports |
| | Delete comment | Remove inappropriate or spam comments |
| | Pin comment | Highlight an official response on a report |
| **Campaign Management** | Create cleanup campaign | Set up an organized community cleanup event with a date, area, and target hotspot |
| | Close campaign | Mark campaign as complete and publish final impact stats |
| | View participants | See registered participants and their in-campaign submissions |
| **Impact Tracking** | View impact dashboard | Total kg removed, number of campaigns, CO₂-equivalent saved across the platform |
| | View per-campaign impact | Stats for each completed campaign |
| **Trust Management** | View reporter trust tiers | See each Reporter's current tier and point total |
| | Override trust tier | Manually promote or demote a Reporter's trust level |
| | Review auto-approved reports | Spot-check reports that bypassed the queue via trust tier |
| **Duplicate Management** | Review flagged duplicates | See reports flagged as potential duplicates |
| | Merge duplicate reports | Link a duplicate to its original; merged report hidden from map |
| **Analytics** | System dashboard | Total scans, objects detected, hotspot count, cleanup completion rate |
| | Per-user analytics | Submissions, approval rate, and feedback score per user |
| | Per-area analytics | Waste density, hotspot trends per geographic region |
| | Model performance | Confidence distributions, class frequency, feedback accuracy rate |
| **System** | View API logs | Request history, error rates, and response latency |
| | Trigger model reload | Hot-reload the active YOLOv8 model without restarting the server |

#### Admin-Only API Endpoints

```http
-- User Management
GET    /admin/users                     Paginated list of all users
GET    /admin/users/{id}                Single user profile + full activity
PUT    /admin/users/{id}/role           Change user role
PUT    /admin/users/{id}/suspend        Toggle account suspension
DELETE /admin/users/{id}               Permanently delete user

-- Report Management
GET    /admin/reports                   All reports (any status, paginated)
PUT    /admin/reports/{id}/approve      Approve → triggers map pin + hotspot recalc
PUT    /admin/reports/{id}/reject       Reject with reason
PUT    /admin/reports/{id}/flag         Flag for further review
DELETE /admin/reports/{id}             Delete report + media from storage

-- Hotspot Management
GET    /admin/hotspots                  All hotspots (including dismissed)
POST   /admin/hotspots/{id}/recalculate Manually recalculate a hotspot
DELETE /admin/hotspots/{id}            Dismiss a hotspot

-- Cleanup Management
POST   /admin/cleanup                   Create a new cleanup request
PUT    /admin/cleanup/{id}/assign       Assign to user
PUT    /admin/cleanup/{id}/status       Update status
DELETE /admin/cleanup/{id}             Cancel and delete cleanup request

-- Model Management
POST   /admin/models                    Register a new model version
PUT    /admin/models/{id}/activate      Switch active inference model
GET    /admin/models                    All registered model versions
DELETE /admin/models/{id}              Remove a model version record

-- Feedback
GET    /admin/feedback                  All community feedback entries
PUT    /admin/feedback/{id}/retrain     Flag feedback entry for retraining
GET    /admin/feedback/export           Download feedback CSV

-- Notifications
POST   /admin/notifications/broadcast   Send to all users
POST   /admin/notifications/send        Send to specific user

-- Comment Moderation
GET    /admin/comments                  All comments (paginated)
DELETE /admin/comments/{id}             Delete any comment

-- Campaign Management
POST   /admin/campaigns                 Create cleanup campaign
PUT    /admin/campaigns/{id}            Edit campaign details
PUT    /admin/campaigns/{id}/close      Close + publish final impact stats
GET    /admin/campaigns                 All campaigns (any status)
GET    /admin/campaigns/{id}/participants  Registered participants list

-- Trust Management
GET    /admin/trust/reporters           Reporters sorted by trust score + tier
PUT    /admin/trust/{user_id}           Override reporter trust tier manually

-- Duplicate Management
GET    /admin/duplicates                Reports flagged as potential duplicates
PUT    /admin/duplicates/{id}/merge     Link duplicate to its original report

-- Impact
GET    /admin/impact                    Full platform environmental impact breakdown

-- Analytics & System
GET    /admin/stats                     Full system analytics
GET    /admin/map/all-pins             All pins including pending/rejected
GET    /admin/logs                      API request logs
POST   /admin/model/reload             Hot-reload active model in memory
GET    /admin/health                   System health check
```

#### Admin Frontend Pages

```
/admin                    → Dashboard: KPI cards, alerts, recent activity feed
/admin/reports            → Report review queue: approve / reject / flag actions
/admin/users              → User table: role badges, suspend toggle, delete
/admin/hotspots           → Hotspot list with severity scores and linked reports
/admin/cleanup            → Cleanup request board: kanban-style status columns
/admin/feedback           → Community feedback table: correct/incorrect flags
/admin/models             → Model version table: metrics, active toggle, upload
/admin/analytics          → Full charts: detections over time, class breakdown,
                            hotspot trends, cleanup completion rate
/admin/map                → Full map with all pins (pending/approved/rejected)
                            + hotspot zone circles
/admin/logs               → API request log viewer with filter by route/status
```

---

### 4.2 Reporter

**Definition:** A Reporter is a field-level contributor — a citizen, volunteer, or waste management field worker — who physically observes waste and submits photo or video evidence with GPS coordinates. Their submission is analyzed by the AI model and, once approved by an Admin, appears as a pin on the public map. Reporters are also the primary workforce for cleanup request fulfillment. They receive notifications when their reports are reviewed and when they are assigned to cleanup jobs.

**How a Reporter account is created:** A Reporter registers via the standard signup form and requests the `reporter` role, or an Admin upgrades an existing User account.

#### Reporter Capabilities

| Area | Action | Description |
|---|---|---|
| **Media Upload** | Upload image | Submit JPG / PNG / WEBP (max 15 MB) |
| | Upload video | Submit MP4 / MOV (max 100 MB) for frame-by-frame analysis |
| | Capture from camera | Use device camera in-browser |
| **Report Submission** | Auto-capture GPS | Browser geolocation fills lat/lng automatically |
| | Manual pin drop | Drop a pin on an embedded map |
| | Add description | Free-text description of the waste situation |
| | Set severity | Low / Medium / High / Critical |
| | Add tags | e.g., `#river`, `#roadside`, `#school` |
| | Preview before submit | Review AI detections and map pin before confirming |
| **My Reports** | View own reports | Full history with Pending / Approved / Rejected status badges |
| | View AI detections | Class and confidence per detection for each submitted report |
| | Edit pending report | Modify description, location, or severity before Admin reviews |
| | Delete pending report | Remove an unreviewed submission |
| | View on map | Jump to map location of any approved report |
| **Cleanup Work** | View assigned cleanups | See cleanup requests assigned to them |
| | Accept cleanup | Confirm they will handle the assigned cleanup job |
| | Mark complete | Mark a cleanup request as completed (with optional photo proof) |
| **Notifications** | Receive report notifications | Get notified when a report is approved or rejected |
| | Receive cleanup notifications | Get notified when assigned a new cleanup request |
| | View notification inbox | See all past notifications with read/unread state |
| **Feedback** | Submit detection feedback | Mark a detection as correct or incorrect and suggest right label |
| **Comments** | Comment on approved reports | Add a text comment to any approved report's thread |
| | Delete own comment | Remove own comment |
| **Campaigns** | View active campaigns | See ongoing community cleanup campaigns |
| | Join campaign | Register as a participant in a cleanup campaign |
| | Submit campaign report | Submit reports that count toward campaign totals while participating |
| | Leave campaign | Withdraw participation before the campaign date |
| **Trust System** | View own trust tier | See current tier (Bronze / Silver / Gold / Verified) and points to next level |
| | Earn trust points | +3 per approved report, +5 per completed cleanup, +1 per positive feedback received |
| **Profile** | View profile | Account info, total reports, approval rate, trust tier, badges earned, cleanup count |
| | Update profile | Change display name, notification preferences |

#### Reporter Submission Workflow

```
REPORTER SUBMISSION FLOW
──────────────────────────────────────────────────────────────────

Step 1: CAPTURE
  Reporter opens /submit
  ├── Uploads image/video  OR
  └── Uses in-browser camera capture

Step 2: AI ANALYSIS  (automatic, instant)
  Frontend sends file → POST /detect
  ├── YOLOv8m runs inference
  ├── Detections returned: class + confidence + bounding box
  └── Preview shown with detection overlay on image

Step 3: GEOLOCATION
  ├── Browser prompts for GPS
  ├── Reporter accepts → lat/lng captured automatically
  └── OR Reporter drops pin on embedded mini-map

Step 4: REPORT DETAILS
  Reporter fills in:
  ├── Description
  ├── Severity (Low / Medium / High / Critical)
  └── Tags (#plastic, #river, ...)

Step 5: PREVIEW & SUBMIT
  Reporter sees summary:
  ├── Uploaded media thumbnail
  ├── AI detection summary (X objects: plastic_bottle ×2 ...)
  ├── Map pin at their location
  └── Submits → POST /report/submit

Step 6: PENDING REVIEW
  Report status = "pending"
  ├── Admin sees it in /admin/reports queue
  ├── Reporter sees "Pending Review" badge
  ├── notification_service sends in-app notification to all Admins
  └── No public map pin yet

Step 7: ADMIN DECISION
  ├── APPROVED → status = "approved"
  │   ├── DB trigger creates map_pins row
  │   ├── DB trigger recalculates pollution_hotspots nearby
  │   ├── analytics row updated for Reporter
  │   └── notification sent to Reporter: "Your report was approved"
  │
  └── REJECTED → status = "rejected"
      ├── review_note stored in reports table
      └── notification sent to Reporter: "Your report was rejected: <reason>"

Step 8: MAP PUBLICATION  (on approval)
  ├── Map pin appears on public /map
  ├── Nearby hotspot severity_score recalculated
  └── If hotspot score crosses threshold → Admin notified to create cleanup request
```

#### Reporter API Endpoints

```http
POST   /detect                    Run AI detection on uploaded image/video
POST   /report/submit             Submit a geolocated report with media
GET    /report/my                 List own reports (all statuses, paginated)
GET    /report/my/{id}            Full detail of one own report
PUT    /report/my/{id}            Edit a pending own report
DELETE /report/my/{id}            Delete a pending own report

GET    /cleanup/my                Cleanup requests assigned to this Reporter
PUT    /cleanup/{id}/accept       Accept a cleanup assignment
PUT    /cleanup/{id}/complete     Mark cleanup as completed (+ optional photo)

GET    /notifications             Own notification inbox (paginated)
PUT    /notifications/{id}/read   Mark a notification as read
PUT    /notifications/read-all    Mark all notifications as read

POST   /feedback                  Submit correction feedback on a detection

GET    /reports/{id}/comments     View comments on an approved report
POST   /reports/{id}/comments     Post a comment
DELETE /comments/{id}             Delete own comment

GET    /campaigns                 Browse campaigns
POST   /campaigns/{id}/join       Join a campaign
POST   /campaigns/{id}/report     Submit a report in the context of a campaign
DELETE /campaigns/{id}/leave      Leave a campaign

GET    /reporter/me/trust         Own trust tier + points + badges
GET    /reporter/me/badges        Own earned badges
```

#### Reporter Frontend Pages

```
/submit           → Multi-step report submission
                     Step 1: Upload + AI analysis preview
                     Step 2: GPS / manual pin location
                     Step 3: Description + severity + tags
                     Step 4: Final preview + submit button

/my-reports       → Personal report history list
                     Status badges: Pending / Approved / Rejected
                     Click row → full report with AI detections

/cleanup/my       → Assigned cleanup jobs
                     Status: Pending Accept / In Progress / Completed
                     Accept button, Mark Complete button with photo upload

/notifications    → Notification inbox
                     Unread count badge in Navbar
                     Mark as read, mark all as read

/campaigns        → Campaign list + join button + in-campaign report submissions

/profile          → Account info, trust tier badge, total reports, approval rate,
                    earned badges display, cleanup stats
```

---

### 4.3 User

**Definition:** A User is a general public member who has registered for an account. Users browse the public waste incident map, explore pollution hotspots, view active cleanup requests in their area, and contribute to model quality by submitting feedback on whether AI detections are correct. Users cannot submit reports.

**How a User account is created:** Anyone self-registers via the signup page. Default role is `user`.

#### User Capabilities

| Area | Action | Description |
|---|---|---|
| **Map Browsing** | View public map | Interactive map with all approved waste report pins |
| | View hotspot zones | See auto-detected pollution hotspot circles, color-coded by severity |
| | Filter by class | Show only specific waste class pins |
| | Filter by severity | Show only pins above a chosen severity level |
| | Filter by date range | Show pins from last 24h / 7d / 30d / all time |
| | View heatmap | Toggle waste density heatmap overlay |
| | View cleanup status | See which hotspots have active cleanup requests |
| **Report Viewing** | Click map pin | View full report: media, AI detections, description, severity |
| | View detection breakdown | Class and confidence scores for each detected object |
| | View nearby hotspot | See which hotspot a report belongs to |
| **Hotspot Browsing** | View hotspot list | Paginated list of active pollution hotspots |
| | View hotspot detail | Reports that form it, severity score, cleanup status |
| **Cleanup Browsing** | View active cleanups | See all publicly visible cleanup requests and their status |
| **Feedback** | Flag AI detection | Mark a detection as correct or incorrect with suggested label |
| **Notifications** | Receive hotspot alerts | Opt-in to notifications when a new hotspot appears near their location |
| | View notification inbox | See all received notifications |
| **Comments** | Comment on a report | Add a comment to any approved report's discussion thread |
| | Delete own comment | Remove own comment |
| **Campaigns** | View campaigns | Browse active and past community cleanup campaigns |
| | Join campaign | Register as a participant |
| | View campaign impact | See total waste removed and participants for each campaign |
| **Watch Zones** | Create a watch zone | Draw a polygon on the map to define a monitored area |
| | Manage watch zones | Edit, rename, or delete own watch zones |
| | Receive zone alerts | Get notified when a new report or hotspot appears inside a watch zone |
| **Profile** | Update profile | Display name, notification preferences, default map location |

#### User API Endpoints

```http
GET    /reports                   Approved public reports (paginated, filterable)
GET    /reports/{id}              Single approved report detail
GET    /map/pins                  All approved map pin coordinates + metadata
GET    /map/heatmap               Aggregated heatmap density data
GET    /map/hotspots              All active pollution hotspot zones
GET    /hotspots                  Paginated hotspot list
GET    /hotspots/{id}             Single hotspot detail + linked reports
GET    /cleanup                   Public list of active cleanup requests
GET    /stats/public              Public platform statistics

POST   /feedback                  Submit detection feedback (correct/incorrect)

GET    /reports/{id}/comments     Comments on a report
POST   /reports/{id}/comments     Post a new comment
DELETE /comments/{id}             Delete own comment

GET    /campaigns                 Active and upcoming cleanup campaigns
GET    /campaigns/{id}            Campaign detail: area, date, participants, impact
POST   /campaigns/{id}/join       Join a campaign
DELETE /campaigns/{id}/leave      Leave a campaign

GET    /watch-zones               Own watch zones
POST   /watch-zones               Create a new watch zone (GeoJSON polygon + name)
PUT    /watch-zones/{id}          Edit watch zone polygon or name
DELETE /watch-zones/{id}          Delete watch zone

GET    /impact                    Public cumulative environmental impact stats

GET    /notifications             Own notification inbox
PUT    /notifications/{id}/read   Mark notification as read
PUT    /notifications/read-all    Mark all as read
```

#### User Frontend Pages

```
/map              → Interactive waste map
                     Approved report pins (color = class, ring = severity)
                     Hotspot circles (red zones, size = severity score)
                     Click pin → report detail panel
                     Click hotspot → hotspot detail panel
                     Toggle: heatmap / cleanup overlays / hotspot zones
                     Filter bar: class / severity / date / has-cleanup

/hotspots         → List view of active pollution hotspots
                     Sort by severity / waste count / date
                     Each row: location, severity score, reports count, cleanup status

/hotspots/{id}    → Hotspot detail
                     Map showing zone + all contributing report pins
                     Stats: total waste, most common class, date range
                     Linked cleanup request status

/reports          → List of approved public reports
                     Sort / filter / search

/reports/{id}     → Report detail
                     Full media viewer
                     AI detections with confidence bars
                     Feedback form (correct/incorrect for each detection)
                     Map inset showing pin + hotspot zone

/cleanup          → Active cleanup tracker
                     Status cards: Pending / In Progress / Completed
                     Linked hotspot and location

/stats            → Public statistics page
                     Total incidents, hotspot count, cleanup completion rate,
                     class distribution chart, trend over time

/impact           → Environmental impact counter
                     Total kg waste removed, equivalent plastic bottles,
                     CO₂-equivalent, number of campaigns completed

/campaigns        → Cleanup campaign browser
                     Upcoming campaigns with location, date, join button
                     Past campaigns with final stats

/campaigns/[id]   → Campaign detail
                     Area map, participating reporters, real-time report count,
                     impact metrics during/after campaign

/watch-zones      → User's personal watch zone manager
                     Draw polygon on map, name it, set notification preferences

/notifications    → Notification inbox

/profile          → Account settings and map preferences
```

---

## 5. Database Design

All data is stored in Supabase (PostgreSQL with PostGIS extension). Supabase handles Auth and Object Storage.

### 5.1 Entity Relationship Diagram

```
users
  │
  ├──< reports >──────────── map_pins
  │        │                     │
  │        ├──< detections        │
  │        │        │             │
  │        │        └──< feedback │
  │        │                      │
  │        ├──< report_comments   │
  │        │                      │
  │        ├── (duplicate_of) ──► reports (self-reference)
  │        │
  │        └──────────────── pollution_hotspots
  │                               │
  │                               ├──< cleanup_requests
  │                               │         │
  │                               │   (assigned_to) → users
  │                               │
  │                               └──< campaign_hotspots ──< cleanup_campaigns
  │                                                               │
  │                                                         < campaign_participants
  │                                                               │
  │                                                           (user_id) → users
  │
  ├──< analytics
  ├──< notifications
  ├──< watch_zones
  ├──< reporter_badges
  └──< impact_log ──── (cleanup_request_id) → cleanup_requests

model_versions   (standalone — active inference model tracking)
```

---

### 5.2 Core Tables

#### `users`

```sql
CREATE TABLE users (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  email            VARCHAR(255)  UNIQUE NOT NULL,
  full_name        VARCHAR(255),
  display_name     VARCHAR(100),
  avatar_url       VARCHAR(512),
  role             VARCHAR(20)   NOT NULL DEFAULT 'user'
                                 CHECK (role IN ('admin', 'reporter', 'user')),
  is_suspended     BOOLEAN       NOT NULL DEFAULT FALSE,
  default_lat      DOUBLE PRECISION,            -- for User map center preference
  default_lng      DOUBLE PRECISION,
  notify_hotspots  BOOLEAN       NOT NULL DEFAULT TRUE,  -- opt-in hotspot alerts
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  last_seen_at     TIMESTAMPTZ
);

CREATE INDEX idx_users_role ON users(role);
```

#### `reports`

```sql
CREATE TABLE reports (
  id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id         UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Media
  media_type          VARCHAR(10)   NOT NULL CHECK (media_type IN ('image', 'video')),
  media_url           VARCHAR(512)  NOT NULL,
  thumbnail_url       VARCHAR(512),
  original_filename   VARCHAR(255),
  file_size_bytes     BIGINT,

  -- Geolocation
  latitude            DOUBLE PRECISION NOT NULL,
  longitude           DOUBLE PRECISION NOT NULL,
  address             VARCHAR(512),
  location            GEOGRAPHY(POINT, 4326),

  -- Report Metadata
  description         TEXT,
  severity            VARCHAR(20)   NOT NULL DEFAULT 'medium'
                                    CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  tags                TEXT[],

  -- AI Detection Summary
  total_objects       INTEGER       NOT NULL DEFAULT 0,
  primary_class       VARCHAR(100),
  avg_confidence      FLOAT,

  -- Workflow Status
  status              VARCHAR(20)   NOT NULL DEFAULT 'pending'
                                    CHECK (status IN ('pending', 'approved', 'rejected', 'flagged')),
  reviewed_by         UUID          REFERENCES users(id),
  review_note         TEXT,
  reviewed_at         TIMESTAMPTZ,

  created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_reports_status       ON reports(status);
CREATE INDEX idx_reports_reporter_id  ON reports(reporter_id);
CREATE INDEX idx_reports_location     ON reports USING GIST(location);
CREATE INDEX idx_reports_created_at   ON reports(created_at DESC);
CREATE INDEX idx_reports_severity     ON reports(severity);
```

#### `detections`

```sql
CREATE TABLE detections (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,

  class_name    VARCHAR(100)  NOT NULL,  -- 'general_waste', 'plastic_bag', 'plastic_bottle'
  confidence    FLOAT         NOT NULL,  -- 0.0 – 1.0

  -- Bounding box (normalized 0-1)
  bbox_x        FLOAT,
  bbox_y        FLOAT,
  bbox_w        FLOAT,
  bbox_h        FLOAT,

  -- Video-specific
  frame_number  INTEGER,
  timestamp_ms  INTEGER,

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_detections_report_id  ON detections(report_id);
CREATE INDEX idx_detections_class_name ON detections(class_name);
```

#### `map_pins`

```sql
CREATE TABLE map_pins (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID          NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,

  latitude      DOUBLE PRECISION NOT NULL,
  longitude     DOUBLE PRECISION NOT NULL,
  location      GEOGRAPHY(POINT, 4326),

  -- Denormalized for fast map rendering
  severity      VARCHAR(20)   NOT NULL,
  primary_class VARCHAR(100),
  total_objects INTEGER       NOT NULL DEFAULT 0,
  thumbnail_url VARCHAR(512),
  address       VARCHAR(512),

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_map_pins_location ON map_pins USING GIST(location);
CREATE INDEX idx_map_pins_severity ON map_pins(severity);
```

#### `analytics`

```sql
CREATE TABLE analytics (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID          UNIQUE REFERENCES users(id) ON DELETE CASCADE,

  total_reports         INTEGER       NOT NULL DEFAULT 0,
  approved_reports      INTEGER       NOT NULL DEFAULT 0,
  rejected_reports      INTEGER       NOT NULL DEFAULT 0,
  total_objects_found   INTEGER       NOT NULL DEFAULT 0,
  cleanups_completed    INTEGER       NOT NULL DEFAULT 0,
  avg_confidence        FLOAT,
  most_common_class     VARCHAR(100),

  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT now()
);
```

---

### 5.3 Production Tables

These five tables bring the platform to production readiness by enabling automated environmental monitoring, operational cleanup workflows, real-time communication, continuous ML improvement, and community quality control.

---

#### `pollution_hotspots`

**Purpose:** Automatically aggregates approved reports within a geographic radius into a single "hotspot" zone. Hotspots give Admins and Users a high-level picture of where waste problems are concentrated, rather than showing individual pins. The `severity_score` is a calculated float that increases with more reports, more objects, and higher individual severity levels.

**How populated:** A database trigger fires every time a report is approved. The `hotspot_service` clusters nearby approved reports (within a configurable radius, default 200 m) using PostGIS and upserts the corresponding hotspot row. If no nearby hotspot exists, a new one is created.

```sql
CREATE TABLE pollution_hotspots (
  id              UUID             PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Centroid of all contributing report locations
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  location        GEOGRAPHY(POINT, 4326),

  -- Aggregated metrics (recalculated on every new report approval)
  total_reports   INTEGER          NOT NULL DEFAULT 0,
  total_waste     INTEGER          NOT NULL DEFAULT 0,  -- sum of total_objects across reports
  severity_score  FLOAT            NOT NULL DEFAULT 0,  -- calculated composite score

  -- Derived display fields
  dominant_class  VARCHAR(100),    -- most detected waste class across all reports
  radius_meters   FLOAT            NOT NULL DEFAULT 200, -- zone radius for map overlay
  address         VARCHAR(512),    -- reverse-geocoded centroid address

  -- Status
  is_active       BOOLEAN          NOT NULL DEFAULT TRUE,
  dismissed_by    UUID             REFERENCES users(id),
  dismissed_at    TIMESTAMPTZ,

  last_updated    TIMESTAMPTZ      NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ      NOT NULL DEFAULT now()
);

CREATE INDEX idx_hotspots_location   ON pollution_hotspots USING GIST(location);
CREATE INDEX idx_hotspots_active     ON pollution_hotspots(is_active);
CREATE INDEX idx_hotspots_severity   ON pollution_hotspots(severity_score DESC);
```

**Severity Score Formula:**
```
severity_score = Σ (report_weight × severity_multiplier)

Where:
  report_weight        = total_objects in report
  severity_multiplier  = low: 1.0 | medium: 1.5 | high: 2.5 | critical: 4.0

Example:
  3 reports: [plastic_bottle ×2, high] + [general_waste ×1, medium] + [plastic_bag ×3, critical]
  score = (2 × 2.5) + (1 × 1.5) + (3 × 4.0) = 5 + 1.5 + 12 = 18.5
```

**Hotspot Display on Map:**
- Circle overlay centered at (latitude, longitude)
- Radius = `radius_meters` (scales with total_reports)
- Color: Green (score < 10) → Yellow (10–30) → Orange (30–60) → Red (> 60)
- Clicking opens hotspot detail panel

---

#### `cleanup_requests`

**Purpose:** Operational task management. When an Admin sees a hotspot with a high severity score, they create a cleanup request linked to that hotspot and assign it to a Reporter (field worker). The request tracks who is doing the cleanup, the expected waste volume, and the completion timeline.

**Lifecycle:** `pending` → `in_progress` → `completed` OR `cancelled`

```sql
CREATE TABLE cleanup_requests (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  hotspot_id      UUID          NOT NULL REFERENCES pollution_hotspots(id) ON DELETE CASCADE,

  -- Assignment
  assigned_to     UUID          REFERENCES users(id) ON DELETE SET NULL,
  created_by      UUID          NOT NULL REFERENCES users(id),

  -- Task details
  status          VARCHAR(20)   NOT NULL DEFAULT 'pending'
                                CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  priority        VARCHAR(20)   NOT NULL DEFAULT 'medium'
                                CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  estimated_waste INTEGER,       -- estimated kg or bag count
  actual_waste    INTEGER,       -- filled in on completion
  notes           TEXT,          -- Admin instructions or Reporter completion notes

  -- Completion evidence
  completion_photo_url VARCHAR(512),

  -- Timestamps
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  accepted_at     TIMESTAMPTZ,  -- when Reporter accepted the job
  completed_at    TIMESTAMPTZ,
  due_at          TIMESTAMPTZ   -- optional deadline set by Admin
);

CREATE INDEX idx_cleanup_hotspot_id  ON cleanup_requests(hotspot_id);
CREATE INDEX idx_cleanup_assigned_to ON cleanup_requests(assigned_to);
CREATE INDEX idx_cleanup_status      ON cleanup_requests(status);
CREATE INDEX idx_cleanup_priority    ON cleanup_requests(priority);
CREATE INDEX idx_cleanup_created_at  ON cleanup_requests(created_at DESC);
```

**Cleanup Workflow:**
```
Admin creates cleanup request (POST /admin/cleanup)
  → status: 'pending'
  → notification sent to assigned Reporter

Reporter receives notification, accepts job (PUT /cleanup/{id}/accept)
  → status: 'in_progress'
  → accepted_at timestamped
  → notification sent to Admin: "Cleanup job accepted"

Reporter completes cleanup (PUT /cleanup/{id}/complete)
  → status: 'completed'
  → actual_waste recorded
  → optional completion photo uploaded
  → completed_at timestamped
  → analytics.cleanups_completed incremented for Reporter
  → notification sent to Admin: "Cleanup completed"
  → hotspot severity_score recalculated (may auto-dismiss if score drops below threshold)
```

---

#### `notifications`

**Purpose:** Centralized in-app notification store. Every system event that needs to reach a user (report approved, report rejected, cleanup assigned, hotspot alert, new model version deployed) creates a row here. The frontend polls this table (or subscribes via Supabase Realtime) to display the notification bell badge count and inbox.

```sql
CREATE TABLE notifications (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Content
  title       VARCHAR(255)  NOT NULL,
  message     TEXT          NOT NULL,
  type        VARCHAR(50)   NOT NULL
              CHECK (type IN (
                'report_approved',
                'report_rejected',
                'cleanup_assigned',
                'cleanup_completed',
                'hotspot_alert',
                'model_updated',
                'system_announcement',
                'feedback_received'
              )),

  -- Optional deep-link to related entity
  entity_type VARCHAR(50),   -- 'report', 'cleanup', 'hotspot', 'model_version'
  entity_id   UUID,          -- FK value of the related entity (not enforced at DB level)

  -- State
  is_read     BOOLEAN        NOT NULL DEFAULT FALSE,
  read_at     TIMESTAMPTZ,

  created_at  TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_id    ON notifications(user_id);
CREATE INDEX idx_notifications_is_read    ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type       ON notifications(type);
```

**Notification Types and Triggers:**

| Type | Triggered By | Recipient |
|---|---|---|
| `report_approved` | Admin approves a report | The Reporter who submitted it |
| `report_rejected` | Admin rejects a report | The Reporter who submitted it |
| `cleanup_assigned` | Admin creates & assigns cleanup | The assigned Reporter |
| `cleanup_completed` | Reporter marks cleanup done | Admin(s) |
| `hotspot_alert` | New hotspot detected near user's default location | Users with `notify_hotspots = true` |
| `model_updated` | Admin activates a new model version | All Admins |
| `system_announcement` | Admin broadcasts message | All users |
| `feedback_received` | User/Reporter submits detection feedback | Admin(s) |

**Frontend Notification Bell:**
```
Navbar shows 🔔 icon with unread count badge
  ├── Click → dropdown shows last 5 notifications
  ├── Each row: icon (type) + title + time-ago + read/unread dot
  ├── "Mark all as read" button
  └── "View all" → /notifications inbox page

Supabase Realtime subscription:
  supabase
    .channel('notifications')
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'notifications',
      filter: `user_id=eq.${currentUser.id}`
    }, (payload) => {
      incrementUnreadCount();
      showToast(payload.new.title);
    })
    .subscribe();
```

---

#### `model_versions`

**Purpose:** Tracks every registered ML model version with its performance metrics. Admins can upload new `.pt` weight files to Supabase Storage, register the version here, and then activate any version to become the live inference model — all without restarting the server. This table provides a full audit trail of model performance over time.

```sql
CREATE TABLE model_versions (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identity
  version_name    VARCHAR(50)   NOT NULL UNIQUE, -- e.g., 'v1.0-yolov8n', 'v2.0-yolov8m'
  description     TEXT,                           -- release notes / what changed

  -- Model file
  model_url       TEXT          NOT NULL,         -- Supabase Storage URL of the .pt file
  file_size_bytes BIGINT,

  -- Training configuration
  architecture    VARCHAR(50),  -- 'yolov8n', 'yolov8s', 'yolov8m', 'yolov8l'
  epochs_trained  INTEGER,
  imgsz           INTEGER,      -- input resolution (e.g., 768)
  dataset_version VARCHAR(50),  -- e.g., 'roboflow-v2'
  training_images INTEGER,

  -- Performance metrics
  mAP50           FLOAT,        -- mAP at IoU 0.50
  mAP5095         FLOAT,        -- mAP at IoU 0.50:0.95

  -- Lifecycle
  is_active       BOOLEAN       NOT NULL DEFAULT FALSE, -- only ONE row true at a time
  registered_by   UUID          NOT NULL REFERENCES users(id),
  activated_by    UUID          REFERENCES users(id),
  activated_at    TIMESTAMPTZ,

  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_model_versions_is_active ON model_versions(is_active);
CREATE INDEX idx_model_versions_mAP50     ON model_versions(mAP50 DESC);
```

**Constraint — Only One Active Model:**
```sql
-- Partial unique index: only one row where is_active = TRUE
CREATE UNIQUE INDEX idx_model_versions_single_active
  ON model_versions(is_active)
  WHERE is_active = TRUE;
```

**Model Activation Flow:**
```
Admin uploads new .pt file → POST /admin/models
  → model_url saved to Supabase Storage: /models/{version_name}.pt
  → model_versions row inserted (is_active = FALSE)

Admin reviews metrics comparison table, decides to activate
  → PUT /admin/models/{id}/activate
  → Old active model: is_active = FALSE
  → New model: is_active = TRUE, activated_at = now()
  → POST /admin/model/reload  (hot-reload in FastAPI)
  → notification type='model_updated' sent to all Admins

FastAPI on startup:
  → SELECT model_url FROM model_versions WHERE is_active = TRUE
  → YOLO(model_url)  -- loads correct version automatically
```

**Admin Model Version Table UI:**

| Version Name | Architecture | mAP50 | mAP50-95 | Epochs | Images | Active | Registered |
|---|---|---|---|---|---|---|---|
| v1.0-yolov8n | YOLOv8n | 0.41 | 0.27 | 50 | 2100 | — | 2026-01-10 |
| v2.0-yolov8s | YOLOv8s | 0.48 | 0.31 | 100 | 2100 | — | 2026-02-15 |
| **v3.0-yolov8m** | **YOLOv8m** | **0.533** | **0.355** | **122** | **2100** | **✅** | **2026-03-21** |

---

#### `feedback`

**Purpose:** Community-driven model quality control. After viewing a report, any authenticated User or Reporter can flag individual detections as correct or incorrect and suggest the right label. Admins review these corrections in the feedback panel and mark confirmed misclassifications for inclusion in the next training dataset. This closes the active learning loop: the community improves the model over time.

```sql
CREATE TABLE feedback (
  id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id         UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  detection_id      UUID          REFERENCES detections(id) ON DELETE CASCADE,

  user_id           UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Feedback content
  is_correct        BOOLEAN       NOT NULL,          -- true = AI was right, false = AI was wrong
  corrected_label   VARCHAR(100),                    -- suggested correct class (if is_correct = false)
  comment           TEXT,                            -- optional free-text explanation

  -- Admin review
  admin_reviewed    BOOLEAN       NOT NULL DEFAULT FALSE,
  mark_for_retrain  BOOLEAN       NOT NULL DEFAULT FALSE, -- flagged to include in next training set
  reviewed_by       UUID          REFERENCES users(id),
  reviewed_at       TIMESTAMPTZ,

  created_at        TIMESTAMPTZ   NOT NULL DEFAULT now(),

  -- One feedback entry per user per detection
  UNIQUE(detection_id, user_id)
);

CREATE INDEX idx_feedback_report_id      ON feedback(report_id);
CREATE INDEX idx_feedback_detection_id   ON feedback(detection_id);
CREATE INDEX idx_feedback_user_id        ON feedback(user_id);
CREATE INDEX idx_feedback_is_correct     ON feedback(is_correct);
CREATE INDEX idx_feedback_mark_retrain   ON feedback(mark_for_retrain) WHERE mark_for_retrain = TRUE;
CREATE INDEX idx_feedback_admin_reviewed ON feedback(admin_reviewed) WHERE admin_reviewed = FALSE;
```

**Feedback Workflow:**
```
User views report detail page (/reports/{id})
  → Each detection card shows: 👍 Correct  /  👎 Wrong
  → Click "Wrong" → dropdown: select correct label + optional comment
  → POST /feedback

Admin reviews in /admin/feedback
  → Sees table: report, AI class, suggested class, user, is_correct
  → Marks confirmed errors as mark_for_retrain = TRUE
  → GET /admin/feedback/export → download CSV for dataset curation
  → Use exported data to retrain model and register new version
```

**Feedback Accuracy Metric (per model version):**
```
accuracy = (is_correct = TRUE) / total_feedback_for_version × 100%

Displayed in /admin/analytics as:
  "Community Feedback Accuracy: 87.3% (based on 412 responses)"
```

---

### 5.4 Supabase Storage Buckets

```
waste-media/          (private — access via signed URLs)
├── images/
│   └── {uuid}.jpg              Reporter-uploaded images
├── videos/
│   └── {uuid}.mp4              Reporter-uploaded videos
├── thumbnails/
│   └── {uuid}.jpg              Auto-generated video thumbnails
└── cleanup-proofs/
    └── {uuid}.jpg              Reporter completion photos for cleanup jobs

model-weights/        (private — admin access only)
└── {version_name}.pt           Registered model weight files
```

---

### 5.5 Database Triggers

```sql
-- 1. Auto-create analytics row on user registration
CREATE OR REPLACE FUNCTION create_user_analytics()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO analytics(user_id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_user_insert
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION create_user_analytics();

-- 2. Auto-create map pin when report is approved
CREATE OR REPLACE FUNCTION create_map_pin_on_approve()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    INSERT INTO map_pins (
      report_id, latitude, longitude, location,
      severity, primary_class, total_objects, thumbnail_url, address
    ) VALUES (
      NEW.id, NEW.latitude, NEW.longitude,
      ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326),
      NEW.severity, NEW.primary_class, NEW.total_objects,
      NEW.thumbnail_url, NEW.address
    )
    ON CONFLICT (report_id) DO UPDATE SET severity = EXCLUDED.severity;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_report_approve
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION create_map_pin_on_approve();

-- 3. Auto-update reporter analytics on report status change
CREATE OR REPLACE FUNCTION update_reporter_analytics()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    UPDATE analytics SET
      total_reports = total_reports + 1,
      approved_reports = approved_reports + 1,
      total_objects_found = total_objects_found + NEW.total_objects,
      updated_at = now()
    WHERE user_id = NEW.reporter_id;
  ELSIF NEW.status = 'rejected' AND OLD.status != 'rejected' THEN
    UPDATE analytics SET
      total_reports = total_reports + 1,
      rejected_reports = rejected_reports + 1,
      updated_at = now()
    WHERE user_id = NEW.reporter_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_report_review
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION update_reporter_analytics();

-- 4. Auto-send notification when report is approved or rejected
CREATE OR REPLACE FUNCTION notify_reporter_on_review()
RETURNS TRIGGER AS $$
DECLARE
  notif_type  VARCHAR(50);
  notif_title VARCHAR(255);
  notif_msg   TEXT;
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    notif_type  := 'report_approved';
    notif_title := 'Your report was approved';
    notif_msg   := 'Your waste report has been approved and is now visible on the public map.';
  ELSIF NEW.status = 'rejected' AND OLD.status != 'rejected' THEN
    notif_type  := 'report_rejected';
    notif_title := 'Your report was not approved';
    notif_msg   := COALESCE('Reason: ' || NEW.review_note, 'Your waste report was rejected by an admin.');
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, title, message, type, entity_type, entity_id)
  VALUES (NEW.reporter_id, notif_title, notif_msg, notif_type, 'report', NEW.id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_report_status_notify
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION notify_reporter_on_review();

-- 5. Auto-send notification when cleanup is assigned
CREATE OR REPLACE FUNCTION notify_cleanup_assignment()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.assigned_to IS NOT NULL AND
     (OLD.assigned_to IS NULL OR OLD.assigned_to != NEW.assigned_to) THEN
    INSERT INTO notifications (user_id, title, message, type, entity_type, entity_id)
    VALUES (
      NEW.assigned_to,
      'You have been assigned a cleanup job',
      'An admin has assigned you a waste cleanup request. Please check /cleanup/my for details.',
      'cleanup_assigned',
      'cleanup',
      NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_cleanup_assign
AFTER INSERT OR UPDATE OF assigned_to ON cleanup_requests
FOR EACH ROW EXECUTE FUNCTION notify_cleanup_assignment();

-- 6. Increment reporter analytics on cleanup completion
CREATE OR REPLACE FUNCTION update_cleanup_analytics()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' AND NEW.assigned_to IS NOT NULL THEN
    UPDATE analytics SET
      cleanups_completed = cleanups_completed + 1,
      updated_at = now()
    WHERE user_id = NEW.assigned_to;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_cleanup_complete
AFTER UPDATE OF status ON cleanup_requests
FOR EACH ROW EXECUTE FUNCTION update_cleanup_analytics();

-- 7. Enforce single active model version
CREATE OR REPLACE FUNCTION enforce_single_active_model()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_active = TRUE THEN
    UPDATE model_versions SET is_active = FALSE WHERE id != NEW.id AND is_active = TRUE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER before_model_activate
BEFORE INSERT OR UPDATE OF is_active ON model_versions
FOR EACH ROW EXECUTE FUNCTION enforce_single_active_model();
```

---

### 5.6 Row Level Security

```sql
-- USERS TABLE
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_row" ON users
  FOR ALL USING (auth.uid() = id);

CREATE POLICY "admins_all_users" ON users
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- REPORTS TABLE
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_approved_reports" ON reports
  FOR SELECT USING (status = 'approved');

CREATE POLICY "reporters_own_reports" ON reports
  FOR ALL USING (reporter_id = auth.uid());

CREATE POLICY "admins_all_reports" ON reports
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- NOTIFICATIONS TABLE
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_notifications" ON notifications
  FOR ALL USING (user_id = auth.uid());

-- FEEDBACK TABLE
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_feedback" ON feedback
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "public_feedback_read" ON feedback
  FOR SELECT USING (TRUE);

CREATE POLICY "admins_all_feedback" ON feedback
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- CLEANUP_REQUESTS TABLE
ALTER TABLE cleanup_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_cleanup_read" ON cleanup_requests
  FOR SELECT USING (status != 'cancelled');

CREATE POLICY "reporters_assigned_cleanup" ON cleanup_requests
  FOR ALL USING (assigned_to = auth.uid());

CREATE POLICY "admins_all_cleanup" ON cleanup_requests
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- POLLUTION_HOTSPOTS TABLE
ALTER TABLE pollution_hotspots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_active_hotspots" ON pollution_hotspots
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "admins_all_hotspots" ON pollution_hotspots
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- MODEL_VERSIONS TABLE
ALTER TABLE model_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_model_read" ON model_versions
  FOR SELECT USING (TRUE);

CREATE POLICY "admins_manage_models" ON model_versions
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );
```

---

## 6. API Reference

### Base URL

```
Development:  http://localhost:8000
Production:   https://api.wastevision.app
```

### Auth Header

```http
Authorization: Bearer <supabase_jwt_token>
```

### Role Access Legend

```
Public     → No token required
User+      → Any authenticated user
Reporter+  → reporter or admin role
Admin      → admin role only
```

---

### 6.1 Auth Endpoints

```http
POST /auth/signup
Body: { email, password, full_name, role? }
Returns: { id, email, role, access_token, refresh_token }

POST /auth/login
Body: { email, password }
Returns: { access_token, refresh_token, token_type, user }

POST /auth/refresh
Body: { refresh_token }
Returns: { access_token, expires_in }

POST /auth/logout
Auth: User+
Returns: { message }
```

---

### 6.2 Detection Endpoint

```http
POST /detect                       [Reporter+]
Content-Type: multipart/form-data
Body: file (image, max 15 MB)

Response 200:
{
  "total_objects": 3,
  "detections": [
    { "class": "plastic_bottle", "confidence": 0.95, "bbox": [x, y, w, h] },
    { "class": "plastic_bag",    "confidence": 0.87, "bbox": [x, y, w, h] },
    { "class": "general_waste",  "confidence": 0.72, "bbox": [x, y, w, h] }
  ],
  "image_url": "/uploads/{uuid}.jpg",
  "processing_ms": 312,
  "model_version": "v3.0-yolov8m"
}
```

---

### 6.3 Report Endpoints

```http
POST /report/submit                [Reporter+]
Body (multipart): file, media_type, latitude, longitude,
                  description, severity, tags (JSON array)
Returns: { id, status: "pending", ... }

GET  /report/my                    [Reporter+]
Query: page, limit, status
Returns: paginated list of own reports

GET  /report/my/{id}               [Reporter+]
Returns: full report with detections

PUT  /report/my/{id}               [Reporter+]  (pending only)
Body: { description, severity, tags }
Returns: updated report

DELETE /report/my/{id}             [Reporter+]  (pending only)
Returns: { message }

GET  /reports                      [Public]
Query: page, limit, class, severity, since
Returns: paginated approved reports

GET  /reports/{id}                 [Public]
Returns: full approved report + detections
```

---

### 6.4 Map Endpoints

```http
GET /map/pins                      [Public]
Query: bbox (S,W,N,E), severity, class, since, limit
Returns: { total, pins: [...] }

GET /map/heatmap                   [Public]
Query: bbox, resolution
Returns: { points: [{ lat, lng, weight }] }

GET /map/hotspots                  [Public]
Query: bbox, min_score
Returns: { hotspots: [{ id, lat, lng, radius_meters, severity_score, ... }] }
```

---

### 6.5 Hotspot Endpoints

```http
GET  /hotspots                     [Public]
Query: page, limit, sort (severity|date)
Returns: paginated hotspot list

GET  /hotspots/{id}                [Public]
Returns: hotspot detail + linked reports

GET  /admin/hotspots               [Admin]
Returns: all hotspots (including dismissed)

POST /admin/hotspots/{id}/recalculate  [Admin]
Returns: updated hotspot with new severity_score

DELETE /admin/hotspots/{id}        [Admin]
Body: { reason }
Returns: { message }
```

---

### 6.6 Cleanup Request Endpoints

```http
GET  /cleanup                      [Public]
Query: page, limit, status, hotspot_id
Returns: paginated cleanup requests (non-cancelled)

GET  /cleanup/my                   [Reporter+]
Returns: cleanup requests assigned to this Reporter

PUT  /cleanup/{id}/accept          [Reporter+]
Returns: { status: "in_progress", accepted_at }

PUT  /cleanup/{id}/complete        [Reporter+]
Body (multipart): actual_waste (int), notes, completion_photo?
Returns: { status: "completed", completed_at }

POST /admin/cleanup                [Admin]
Body: { hotspot_id, assigned_to?, priority, estimated_waste, notes, due_at? }
Returns: created cleanup request

PUT  /admin/cleanup/{id}/assign    [Admin]
Body: { assigned_to }
Returns: updated cleanup request

PUT  /admin/cleanup/{id}/status    [Admin]
Body: { status, notes? }
Returns: updated cleanup request

DELETE /admin/cleanup/{id}         [Admin]
Returns: { message }
```

---

### 6.7 Notification Endpoints

```http
GET  /notifications                [User+]
Query: page, limit, is_read
Returns: paginated notification inbox

PUT  /notifications/{id}/read      [User+]
Returns: { is_read: true, read_at }

PUT  /notifications/read-all       [User+]
Returns: { updated_count }

POST /admin/notifications/broadcast    [Admin]
Body: { title, message, type: "system_announcement" }
Returns: { sent_count }

POST /admin/notifications/send         [Admin]
Body: { user_id, title, message, type }
Returns: created notification
```

---

### 6.8 Feedback Endpoints

```http
POST /feedback                     [User+]
Body: {
  report_id,
  detection_id?,
  is_correct,
  corrected_label?,
  comment?
}
Returns: created feedback entry

GET  /admin/feedback               [Admin]
Query: page, limit, is_correct, admin_reviewed
Returns: paginated feedback list

PUT  /admin/feedback/{id}/retrain  [Admin]
Body: { mark_for_retrain: true, notes? }
Returns: updated feedback entry

GET  /admin/feedback/export        [Admin]
Returns: CSV download of all feedback marked for retraining
```

---

### 6.9 Model Version Endpoints

```http
GET  /models                       [Public]
Returns: all model versions (version_name, mAP50, mAP5095, is_active, created_at)

GET  /models/{id}                  [Public]
Returns: full model version detail

POST /admin/models                 [Admin]
Body (multipart): version_name, description, model_file (.pt),
                  architecture, epochs_trained, imgsz, mAP50, mAP5095,
                  dataset_version, training_images
Returns: created model version

PUT  /admin/models/{id}/activate   [Admin]
Returns: { message, active_model: version_name }

DELETE /admin/models/{id}          [Admin]  (cannot delete active model)
Returns: { message }
```

---

### 6.10 Admin Analytics & System Endpoints

```http
GET /admin/stats                   [Admin]
Returns: {
  total_users, total_reporters, total_reports,
  pending_reports, approved_reports, rejected_reports,
  total_objects_detected, active_hotspots,
  open_cleanups, completed_cleanups,
  feedback_accuracy_pct,
  active_model: { version_name, mAP50 }
}

GET /admin/users                   [Admin]
GET /admin/users/{id}              [Admin]
PUT /admin/users/{id}/role         [Admin]
PUT /admin/users/{id}/suspend      [Admin]
DELETE /admin/users/{id}           [Admin]

GET /admin/reports                 [Admin]
PUT /admin/reports/{id}/approve    [Admin]
PUT /admin/reports/{id}/reject     [Admin]
PUT /admin/reports/{id}/flag       [Admin]
DELETE /admin/reports/{id}         [Admin]

GET  /admin/map/all-pins           [Admin]
GET  /admin/logs                   [Admin]
POST /admin/model/reload           [Admin]
GET  /admin/health                 [Admin]

GET  /stats/public                 [Public]
```

---

## 7. Frontend Pages & Components

### Complete Page Inventory

| Route | Access | Status | Description |
|---|---|---|---|
| `/` | All | Implemented | Quick detect (image upload + AI result) |
| `/about` | All | Implemented | Model info, tech stack, dataset |
| `/history` | User+ | Implemented (mock) | Detection history |
| `/auth/login` | Public | Planned | Login form |
| `/auth/signup` | Public | Planned | Registration + role selection |
| `/submit` | Reporter+ | Planned | Multi-step report submission |
| `/my-reports` | Reporter+ | Planned | Own report history with status |
| `/cleanup/my` | Reporter+ | Planned | Assigned cleanup jobs |
| `/map` | All | Planned | Interactive map: pins + hotspots |
| `/hotspots` | All | Planned | Hotspot list |
| `/hotspots/[id]` | All | Planned | Hotspot detail + linked reports |
| `/cleanup` | All | Planned | Public cleanup request tracker |
| `/reports` | All | Planned | Approved report list |
| `/reports/[id]` | All | Planned | Report detail + feedback form |
| `/models` | All | Planned | Model version history |
| `/stats` | All | Planned | Public platform statistics |
| `/impact` | All | Planned | Live environmental impact counter |
| `/campaigns` | All | Planned | Campaign browser |
| `/campaigns/[id]` | All | Planned | Campaign detail + leaderboard |
| `/watch-zones` | User+ | Planned | Personal watch zone manager |
| `/notifications` | User+ | Planned | Notification inbox |
| `/profile` | User+ | Planned | Account settings |
| `/admin` | Admin | Planned | Admin dashboard |
| `/admin/reports` | Admin | Planned | Report review queue |
| `/admin/users` | Admin | Planned | User management |
| `/admin/hotspots` | Admin | Planned | Hotspot management |
| `/admin/cleanup` | Admin | Planned | Cleanup assignment board |
| `/admin/feedback` | Admin | Planned | Feedback review panel |
| `/admin/models` | Admin | Planned | Model version control |
| `/admin/analytics` | Admin | Planned | Full analytics charts |
| `/admin/campaigns` | Admin | Planned | Campaign creation and management |
| `/admin/duplicates` | Admin | Planned | Duplicate report review queue |
| `/admin/impact` | Admin | Planned | Full platform impact breakdown |

### Existing Components

#### `Navbar.tsx` (implemented)
- Logo: "WasteVision AI" with hexagon icon
- Nav links: Detect | History | About
- Active link highlighting via `usePathname()`
- "API Live" green status dot

**Will be extended with:**
- Role-conditional nav links (Submit / My Reports / Cleanup for Reporter)
- Admin nav section
- `NotificationBell` component (unread count badge)

### Planned Components

#### `NotificationBell.tsx`
- Bell icon with unread count badge
- Click → dropdown showing last 5 notifications
- Each item: type icon + title + time-ago + read dot
- "Mark all read" + "View all" links
- Supabase Realtime subscription for live updates

#### `MapView.tsx`
- Leaflet map wrapper
- Renders approved `map_pins` as colored markers
- Renders `pollution_hotspots` as semi-transparent circles
- Filter bar: class / severity / date / cleanup overlay toggle
- Click handler: opens detail side panel for pin or hotspot

#### `HotspotMarker.tsx`
- Circle overlay sized by `radius_meters`
- Color coded by severity_score (green → yellow → orange → red)
- Pulsing animation if hotspot has no active cleanup request

#### `FeedbackForm.tsx`
- Inline on `/reports/[id]` page
- Per-detection: 👍 Correct / 👎 Wrong radio
- Wrong → dropdown: select correct class + optional comment
- Submits `POST /feedback`

#### `ModelVersionCard.tsx`
- Version name, architecture, mAP50, mAP50-95, training date
- Active badge (green) or inactive
- Admin-only: Activate button

---

## 8. ML Model & Detection Pipeline

### Current Production Model

| Attribute | Value |
|---|---|
| Architecture | YOLOv8 Medium (YOLOv8m) |
| Version Name | v3.0-yolov8m |
| Parameters | ~25.9 million |
| File | `backend/model/best.pt` (155 MB) |
| Training Resolution | 768 × 768 px |
| Best Epoch | 122 of 150 |
| Best mAP50 | 0.533 |
| Best mAP50-95 | 0.355 |
| Classes | 3 |

### Detection Classes

| ID | Class Name | Display | Map Pin Color |
|---|---|---|---|
| 0 | `general_waste` | General Waste | #f59e0b (amber) |
| 1 | `plastic_bag` | Plastic Bag | #ef4444 (red) |
| 2 | `plastic_bottle` | Plastic Bottle | #3b82f6 (blue) |

### Inference Pipeline

```
UPLOAD → VALIDATE → SAVE → YOLO INFERENCE → POST-PROCESS → RESPONSE

1. POST /detect received (multipart/form-data)
2. Validate: MIME type image/*, size ≤ 15 MB
3. Save file: backend/uploads/{uuid}.jpg (dev) / Supabase Storage (prod)
4. model = active YOLO instance (loaded at startup from model_versions)
5. results = model(file_path)
   ├── Device: CUDA if available, else CPU
   ├── Input resized to 768×768
   └── Confidence threshold: 0.25
6. Iterate results[0].boxes:
   ├── class_id  = box.cls[0].item()
   ├── class_name = model.names[class_id]
   ├── confidence = box.conf[0].item()
   └── bbox      = box.xyxyn[0].tolist()  (normalized)
7. Return JSON: { total_objects, detections, image_url, processing_ms, model_version }
```

### Video Processing Pipeline (Planned)

```
POST /detect with video file
  → OpenCV: extract 1 frame per 30 frames
  → YOLOv8 inference on each frame
  → Aggregate: deduplicate, compute most common class
  → Generate thumbnail from highest-detection frame
  → Return aggregated summary + per-frame breakdown
```

### Model Version Management

```
FastAPI startup:
  SELECT model_url FROM model_versions WHERE is_active = TRUE LIMIT 1
  global _model = YOLO(model_url)

POST /admin/model/reload:
  SELECT model_url FROM model_versions WHERE is_active = TRUE LIMIT 1
  global _model = YOLO(model_url)  # hot reload without restart
```

### Training History

| Experiment | Model | Epochs | Resolution | mAP50 |
|---|---|---|---|---|
| train/ | YOLOv8n | 50 | 640 | Low |
| train2/ | YOLOv8n | 50 | 640 | Low |
| train3/ | YOLOv8s | 100 | 768 | Medium |
| **waste_v2/** | **YOLOv8m** | **122/150** | **768** | **0.533** |

---

## 9. Map System

### Overview

The `/map` page is the central user-facing feature. It renders:
1. **Report pins** — one per approved report, color = primary class, ring thickness = severity
2. **Hotspot circles** — one per active `pollution_hotspots` row, color = severity score band
3. **Cleanup overlays** — checkmark icon on hotspot circles that have an active cleanup request
4. **Heatmap layer** — toggleable density overlay

### Pin Styling

```
Pin color:
  plastic_bottle → #3b82f6 (blue)
  plastic_bag    → #ef4444 (red)
  general_waste  → #f59e0b (amber)

Severity ring:
  low      → 1px gray ring
  medium   → 2px yellow ring
  high     → 3px orange ring
  critical → 4px red ring + pulse animation
```

### Hotspot Circle Styling

```
Color by severity_score:
  0  – 10  → rgba(34, 197, 94, 0.25)   green
  10 – 30  → rgba(234, 179, 8, 0.30)   yellow
  30 – 60  → rgba(249, 115, 22, 0.35)  orange
  > 60     → rgba(239, 68, 68, 0.40)   red

Radius = hotspot.radius_meters (displayed to scale with map zoom)

Pulsing red glow if severity_score > 60 AND no active cleanup request
```

### Spatial Query for Map Pins

```sql
SELECT
  mp.id, mp.latitude, mp.longitude,
  mp.severity, mp.primary_class, mp.total_objects,
  mp.thumbnail_url, mp.address, mp.created_at
FROM map_pins mp
WHERE ST_Within(
  mp.location,
  ST_MakeEnvelope(:west, :south, :east, :north, 4326)
)
ORDER BY mp.created_at DESC
LIMIT 200;
```

### Spatial Query for Hotspot Pins

```sql
SELECT
  ph.id, ph.latitude, ph.longitude, ph.radius_meters,
  ph.severity_score, ph.total_reports, ph.total_waste,
  ph.dominant_class, ph.address,
  cr.status AS cleanup_status
FROM pollution_hotspots ph
LEFT JOIN cleanup_requests cr ON cr.hotspot_id = ph.id
  AND cr.status NOT IN ('cancelled', 'completed')
WHERE ph.is_active = TRUE
  AND ST_DWithin(
    ph.location,
    ST_MakeEnvelope(:west, :south, :east, :north, 4326)::geography,
    0
  );
```

---

## 10. Notification System

### Architecture

```
EVENT OCCURS
  ├── DB trigger (report approved/rejected, cleanup assigned)
  │     → INSERT INTO notifications
  └── Application code (hotspot alert, broadcast)
        → notification_service.send()

DELIVERY
  ├── In-app: Supabase Realtime subscription
  │     → Frontend updates bell badge count in real time
  │     → Toast popup for new notification
  └── Future: Email (Supabase SMTP) / Push (Web Push API)

FRONTEND READS
  GET /notifications → paginated inbox
  PUT /notifications/{id}/read → mark read
  PUT /notifications/read-all  → mark all read
```

### Notification Types Reference

| Type | Icon | Color | Triggered When |
|---|---|---|---|
| `report_approved` | ✅ | Green | Admin approves a report |
| `report_rejected` | ❌ | Red | Admin rejects a report |
| `cleanup_assigned` | 🧹 | Blue | Admin assigns cleanup to Reporter |
| `cleanup_completed` | 🏁 | Green | Reporter marks cleanup done |
| `hotspot_alert` | 🔥 | Orange | New hotspot near user's location |
| `model_updated` | 🤖 | Purple | New model version activated |
| `system_announcement` | 📢 | Gray | Admin broadcast |
| `feedback_received` | 💬 | Teal | User submits detection feedback |

---

## 11. Authentication & Authorization

### Auth Flow

```
SIGNUP
  POST /auth/signup → Supabase Auth creates user
  INSERT users row → analytics row auto-created (trigger)
  JWT returned

LOGIN
  POST /auth/login → Supabase Auth validates
  access_token (1h) + refresh_token (7d) returned
  Stored in httpOnly cookie (not localStorage)

PROTECTED REQUEST
  Browser sends Authorization: Bearer <token>
  FastAPI: verify_jwt_token() decodes JWT
  Fetch role from users table
  Attach { id, email, role } to request.state.user

ROLE CHECK
  require_role("reporter", "admin") → enforce in route dependency
  403 returned if role not in allowed list
```

### JWT Middleware

```python
async def verify_jwt_token(credentials = Depends(security)) -> dict:
    user = supabase.auth.get_user(credentials.credentials)
    row = supabase.table("users")
             .select("role, is_suspended")
             .eq("id", user.user.id).single().execute()
    if row.data["is_suspended"]:
        raise HTTPException(403, "Account suspended")
    return { "id": user.user.id, "role": row.data["role"] }

def require_role(*roles: str):
    async def check(user = Depends(verify_jwt_token)):
        if user["role"] not in roles:
            raise HTTPException(403, "Insufficient permissions")
        return user
    return check
```

### Role Permission Matrix

| Permission | User | Reporter | Admin |
|---|:---:|:---:|:---:|
| Browse public map | ✅ | ✅ | ✅ |
| View approved reports | ✅ | ✅ | ✅ |
| View hotspots | ✅ | ✅ | ✅ |
| View public cleanups | ✅ | ✅ | ✅ |
| View model versions | ✅ | ✅ | ✅ |
| Submit detection feedback | ✅ | ✅ | ✅ |
| Receive notifications | ✅ | ✅ | ✅ |
| Upload image for detection | ❌ | ✅ | ✅ |
| Submit geolocated report | ❌ | ✅ | ✅ |
| Manage own reports | ❌ | ✅ | ✅ |
| Accept / complete cleanup jobs | ❌ | ✅ | ✅ |
| View all reports (any status) | ❌ | ❌ | ✅ |
| Approve / reject reports | ❌ | ❌ | ✅ |
| Create cleanup requests | ❌ | ❌ | ✅ |
| Assign cleanups | ❌ | ❌ | ✅ |
| Manage hotspots | ❌ | ❌ | ✅ |
| Register model versions | ❌ | ❌ | ✅ |
| Activate model versions | ❌ | ❌ | ✅ |
| Review feedback for retraining | ❌ | ❌ | ✅ |
| Manage user roles | ❌ | ❌ | ✅ |
| Suspend / delete users | ❌ | ❌ | ✅ |
| View API logs | ❌ | ❌ | ✅ |
| Broadcast notifications | ❌ | ❌ | ✅ |
| Comment on approved reports | ✅ | ✅ | ✅ |
| Delete own comments | ✅ | ✅ | ✅ |
| Moderate / delete any comment | ❌ | ❌ | ✅ |
| Browse cleanup campaigns | ✅ | ✅ | ✅ |
| Join cleanup campaign | ✅ | ✅ | ✅ |
| Submit campaign reports | ❌ | ✅ | ✅ |
| Create / manage campaigns | ❌ | ❌ | ✅ |
| Create watch zones | ✅ | ✅ | ✅ |
| Receive watch zone alerts | ✅ | ✅ | ✅ |
| Earn reporter trust points | ❌ | ✅ | ✅ |
| Auto-approve submissions (Gold/Verified tier) | ❌ | ✅ (tier 3+) | ✅ |
| Override trust tiers | ❌ | ❌ | ✅ |
| View environmental impact page | ✅ | ✅ | ✅ |
| View full impact analytics | ❌ | ❌ | ✅ |
| Flag potential duplicate report | ❌ | ✅ | ✅ |
| Merge duplicate reports | ❌ | ❌ | ✅ |

---

## 12. File Storage Architecture

### Development (current)

```
backend/uploads/{uuid}.jpg     → Served at GET /uploads/{uuid}.jpg
                                  via FastAPI StaticFiles
```

### Production (Supabase Storage)

```
waste-media/    (private bucket)
├── images/          {uuid}.jpg
├── videos/          {uuid}.mp4
├── thumbnails/      {uuid}.jpg
└── cleanup-proofs/  {uuid}.jpg

model-weights/  (admin-only bucket)
└── {version_name}.pt
```

---

## 13. Security Design

### Implemented

| Control | Status |
|---|---|
| Credentials in `.env` (gitignored) | ✅ |
| `.gitignore` covers model weights, venv, uploads | ✅ |
| CORS configured | Dev only — `*` |

### Required for Production

```python
# CORS restriction
CORSMiddleware(allow_origins=["https://wastevision.app"])

# Rate limiting (slowapi)
@limiter.limit("30/minute")   # /detect
@limiter.limit("10/minute")   # /auth/login
@limiter.limit("5/minute")    # /auth/signup

# File validation
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_SIZE = 15 * 1024 * 1024

# JWT in httpOnly cookie (not localStorage)
# SameSite=Strict, Secure flag in production
# Token revocation via supabase.auth.sign_out()

# Supabase RLS enforced on all tables (see Section 5.6)
```

---

## 14. Data Flow Diagrams

### Reporter Submission + Hotspot Recalculation

```
Reporter                   FastAPI                  Supabase
────────                   ───────                  ────────
Upload image
  │── POST /detect ────────►
  │                         YOLO inference
  │◄── detections ──────────
Fill form + GPS
  │── POST /report/submit ──►
  │                         Upload media ──────────► Storage
  │                         INSERT reports ─────────► reports table
  │                         INSERT detections ──────► detections table
  │◄── { status: pending } ──
  │
  │                (Admin reviews in /admin/reports)
  │                         UPDATE reports status='approved'
  │                           DB trigger: INSERT map_pins
  │                           DB trigger: hotspot_service recalculates
  │                               ├─ Find reports within 200m
  │                               ├─ Compute severity_score
  │                               └─ UPSERT pollution_hotspots
  │                           DB trigger: INSERT notifications (report_approved → Reporter)
  │                           DB trigger: if hotspot score > threshold:
  │                               INSERT notifications (hotspot_alert → nearby Users)
  │◄── notification arrives (Realtime) ────────────────
  │   "Your report was approved"
```

### Admin Cleanup Workflow

```
Admin                      FastAPI                  Supabase
─────                      ───────                  ────────
View /admin/hotspots
  │── GET /admin/hotspots ──► fetch all hotspots
  │◄── hotspot list ──────────
Select hotspot, create cleanup
  │── POST /admin/cleanup ──►
  │   { hotspot_id,           INSERT cleanup_requests ─► cleanup_requests
  │     assigned_to: reporter, DB trigger: INSERT notifications
  │     priority: 'high' }        (cleanup_assigned → Reporter)
  │◄── { id, status: pending }─

(Reporter receives notification, opens /cleanup/my)
  │── PUT /cleanup/{id}/accept
  │                           UPDATE cleanup status='in_progress' ─► cleanup_requests
  │                           INSERT notifications (Admin: accepted)
  │◄── { status: in_progress }

(Reporter completes cleanup, uploads photo)
  │── PUT /cleanup/{id}/complete
  │   { actual_waste, photo }
  │                           Upload photo ─────────► Storage
  │                           UPDATE cleanup status='completed'
  │                           UPDATE analytics.cleanups_completed
  │                           hotspot_service recalculates severity_score
  │                           INSERT notifications (Admin: completed)
  │◄── { status: completed }
```

### Feedback → Retraining Loop

```
User views /reports/{id}
  └── Sees detection: "plastic_bottle 95%"
  └── Clicks 👎 Wrong → selects "general_waste"
  └── POST /feedback { report_id, detection_id, is_correct: false, corrected_label: "general_waste" }
      INSERT feedback row
      INSERT notifications (Admin: feedback_received)

Admin reviews /admin/feedback
  └── Sees table of flagged detections
  └── Confirms mis-detection
  └── PUT /admin/feedback/{id}/retrain { mark_for_retrain: true }

Admin exports
  └── GET /admin/feedback/export → CSV download
  └── Curates into new training dataset
  └── Retrains YOLOv8 model
  └── POST /admin/models (register new version + upload .pt)
  └── PUT /admin/models/{id}/activate
  └── POST /admin/model/reload  (hot-swap model in memory)
  └── All future /detect calls use new model version
```

---

## 15. Dataset & Training

### Dataset

| Attribute | Value |
|---|---|
| Source | Roboflow Universe |
| Project | water-waste-detection-bfvku v2 |
| License | CC BY 4.0 |
| Total Images | 2,521 |
| Format | YOLOv8 BBOX (XYWH normalized) |

| Split | Images | % |
|---|---|---|
| Train | ~2,100 | 83% |
| Validation | ~300 | 12% |
| Test | ~120 | 5% |

### data.yaml

```yaml
train: ../train/images
val: ../valid/images
test: ../test/images
nc: 3
names: ['general_waste', 'plastic_bag', 'plastic_bottle']
roboflow:
  workspace: water-garbage-detection
  project: water-waste-detection-bfvku
  version: 2
  license: CC BY 4.0
```

### Training Config (waste_v2/args.yaml)

```yaml
model: yolov8m.pt
data: dataset/data.yaml
epochs: 150
imgsz: 768
cos_lr: true
patience: 50
save_period: 10
device: 0
```

---

## 16. Configuration Reference

### `backend/.env`

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=eyJ...

MODEL_PATH=model/best.pt
HOST=0.0.0.0
PORT=8000

MAX_IMAGE_SIZE_MB=15
MAX_VIDEO_SIZE_MB=100
HOTSPOT_RADIUS_METERS=200
HOTSPOT_SCORE_CLEANUP_THRESHOLD=30.0

CORS_ORIGINS=http://localhost:3000
```

### `frontend/.env.local`

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
NEXT_PUBLIC_MAPBOX_TOKEN=pk.eyJ...
```

### `frontend/next.config.ts`

```typescript
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};
```

---

## 17. Development Setup

### Prerequisites

- Python 3.10+, Node.js 18+, Git
- GPU optional (CUDA for faster inference)

### Quick Start

```bash
# Clone
git clone https://github.com/adithyasn11/waste-detection.git
cd waste-detection

# Setup (Windows)
setup.bat

# Configure env
cd backend && copy .env.example .env
# Edit .env with Supabase credentials

# Start both servers
npm run dev
# Frontend: http://localhost:3000
# Backend:  http://localhost:8000
```

### Manual Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # Unix
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

---

## 18. Deployment Architecture

### Production Stack

```
Vercel CDN (Next.js frontend)
  └── HTTPS → Railway / Render (FastAPI + Docker, port 443)
                 └── Supabase Cloud (PostgreSQL + PostGIS + Auth + Storage)
```

### Docker (Planned)

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 19. Known Limitations & Roadmap

### Current Limitations

| Issue | Fix |
|---|---|
| Supabase not integrated | Implement `supabase_client.py`, wire all endpoints |
| History page uses mock data | Connect to Supabase `reports` table |
| Monolithic `main.py` | Refactor to `/app/routers/` module pattern |
| Local file storage only | Migrate to Supabase Storage |
| No authentication | Implement JWT middleware |
| CORS allows `*` | Restrict to production domain |
| No rate limiting | Add `slowapi` middleware |
| No video support | Implement OpenCV frame extraction pipeline |
| No map page | Build `/map` with Leaflet |
| 3 waste classes only | Expand dataset, retrain, register new model version |
| Pollution hotspots not calculated | Implement `hotspot_service.py` with PostGIS clustering |
| No notifications | Implement notification engine + Supabase Realtime |
| No cleanup workflow | Implement cleanup request endpoints and UI |
| No model version control | Implement model_versions table and admin UI |
| No feedback loop | Implement feedback endpoints and admin review panel |
| No community discussion on reports | Implement report_comments table and thread UI |
| No area subscriptions | Implement watch_zones with PostGIS polygon checks |
| No reporter trust system | Implement trust scoring, tiers, auto-approve logic |
| No community campaigns | Implement cleanup_campaigns and participant management |
| No impact tracking | Implement impact_log and cumulative stats dashboard |
| No duplicate detection | Implement PostGIS proximity check on report submission |

### Development Roadmap

```
PHASE 1 — Backend Foundation
  ├── Wire supabase_client.py (singleton)
  ├── Implement JWT auth middleware + require_role()
  ├── Persist /detect results to reports + detections tables
  ├── Implement /report/submit endpoint
  ├── Implement /map/pins endpoint
  └── Migrate uploads → Supabase Storage

PHASE 2 — Production Tables
  ├── Deploy all 5 new table schemas + triggers + RLS
  ├── hotspot_service.py (PostGIS clustering + severity scoring)
  ├── notification_service.py (insert + Supabase Realtime)
  ├── feedback endpoints (POST /feedback, admin review)
  ├── model_versions endpoints (register, activate, hot-reload)
  └── cleanup_requests endpoints (full CRUD + assignment)

PHASE 3 — Frontend Role System
  ├── /auth/login + /auth/signup pages
  ├── Reporter: /submit multi-step form
  ├── Reporter: /my-reports, /cleanup/my
  ├── User: /map (Leaflet + pins + hotspot circles)
  ├── User: /hotspots, /cleanup, /reports/[id] with feedback
  ├── Notification bell + /notifications inbox
  └── Admin: /admin/*, /admin/models, /admin/cleanup

PHASE 4 — Video Support
  ├── Video upload on /submit
  ├── OpenCV frame extraction in backend
  ├── Per-frame inference + aggregation
  └── Thumbnail generation

PHASE 5 — Production Hardening
  ├── Rate limiting (slowapi)
  ├── CORS restriction to production domain
  ├── Dockerize backend
  ├── Deploy frontend to Vercel, backend to Railway
  ├── Enable all Supabase RLS policies
  └── Monitoring: error rate, latency dashboards

PHASE 6 — Real-World Community Features
  ├── report_comments table + API + UI (comment threads on reports)
  ├── watch_zones table + API + UI (area subscriptions with polygon drawing)
  ├── reporter_trust_tier logic (points, tiers, auto-approve Gold+)
  ├── reporter_badges table + award triggers
  ├── cleanup_campaigns + campaign_participants tables + full UI
  ├── impact_log table + cumulative CO₂/kg impact dashboard
  ├── Duplicate detection service (PostGIS proximity check on submission)
  └── Admin duplicate merge workflow

PHASE 7 — Scale & Ecosystem
  ├── Expand waste classes (retrain with feedback-curated data)
  ├── Email notifications (Supabase SMTP integration)
  ├── Web Push notifications (service worker)
  ├── Reporter leaderboard (trust tier rankings, badges showcase)
  ├── Mobile PWA (offline capture queue + sync on reconnect)
  └── Public open data API (NGOs, municipalities, researchers)
```

---

## 20. Glossary

| Term | Definition |
|---|---|
| **Reporter** | Registered user who uploads media and submits geolocated waste reports; also fulfils cleanup jobs |
| **User** | Registered public member who browses the map, views reports, and submits detection feedback |
| **Admin** | Privileged user who manages the entire platform: approvals, hotspots, cleanups, model versions |
| **Pollution Hotspot** | Auto-calculated geographic zone aggregating nearby approved reports, scored by waste severity |
| **Severity Score** | Composite float calculated from total objects and individual report severities within a hotspot |
| **Cleanup Request** | Operational task linked to a hotspot, assigned to a Reporter for field waste removal |
| **Detection** | A single identified waste object from YOLOv8 inference: class name + confidence + bounding box |
| **Report** | A Reporter's submission: media + GPS + description + AI detections, subject to Admin review |
| **Map Pin** | Geographic marker on the public map representing one approved report |
| **Feedback** | A user's correction of an AI detection (correct/incorrect + suggested label) |
| **Active Learning** | ML improvement loop: community feedback → curated data → model retrain → new model version |
| **Model Version** | A specific registered `.pt` weight file with recorded performance metrics and activation history |
| **mAP50** | Mean Average Precision at IoU ≥ 0.50 — primary detection accuracy metric |
| **mAP50-95** | Mean Average Precision averaged across IoU thresholds 0.50–0.95 |
| **Bbox** | Bounding box — rectangle enclosing a detected object (normalized 0–1 coordinates) |
| **Supabase Realtime** | PostgreSQL change subscription used for live notification delivery |
| **PostGIS** | PostgreSQL extension for geographic / spatial queries (radius search, bounding boxes) |
| **RLS** | Row Level Security — PostgreSQL feature controlling row access per authenticated user |
| **RBAC** | Role-Based Access Control — permissions determined by the user's assigned role |
| **JWT** | JSON Web Token — signed credential for stateless API authentication |
| **ASGI** | Asynchronous Server Gateway Interface — Python async web server standard (used by FastAPI) |
| **BaaS** | Backend as a Service — hosted platform providing database, auth, and storage (Supabase) |
| **Watch Zone** | A user-defined geographic polygon that triggers notifications when new waste activity occurs inside it |
| **Trust Tier** | A Reporter's earned credibility level (Bronze/Silver/Gold/Verified) based on approved reports and cleanups |
| **Auto-Approve** | Gold and Verified Reporters have submissions published directly to the map without Admin review |
| **Cleanup Campaign** | An organized, time-bound community cleanup event with registered participants and tracked impact |
| **Impact Log** | Record of waste removed during a cleanup, used to compute platform-wide environmental statistics |
| **Duplicate Report** | A submission filed within a short distance of an existing approved report of the same waste class |
| **Comment Thread** | A public discussion attached to an approved report where Users and Reporters can exchange observations |
| **CO₂-Equivalent** | Estimated greenhouse gas impact of plastic waste diverted; used for environmental impact dashboards |

---

## 21. Real-World Feature Systems

This section documents the six additional systems designed to make WasteVision AI function as a genuine real-world environmental platform — not just a detection demo. Each feature addresses a specific real-world operational need.

---

### 21.1 Report Comments

**Problem it solves:** Once a report is published on the map, there is no way for the community to add context, updates, or local knowledge. A resident might know the garbage has been there for three months. A council worker might want to post "Cleanup scheduled for Friday." Without comments, the platform is one-directional.

**How it works:** Any authenticated User or Reporter can post comments on any approved report. Comments are displayed in a thread below the report detail page. Reporters are notified when their own reports receive new comments. Admins can delete any comment for moderation.

#### Table: `report_comments`

```sql
CREATE TABLE report_comments (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id   UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id     UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  body        TEXT          NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  is_pinned   BOOLEAN       NOT NULL DEFAULT FALSE,   -- Admin can pin official responses
  is_deleted  BOOLEAN       NOT NULL DEFAULT FALSE,   -- Soft delete for moderation

  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_comments_report_id  ON report_comments(report_id);
CREATE INDEX idx_comments_user_id    ON report_comments(user_id);
CREATE INDEX idx_comments_created_at ON report_comments(created_at ASC);
```

#### API Endpoints

```http
GET    /reports/{id}/comments        [Public]      Paginated comment thread
POST   /reports/{id}/comments        [User+]       Post a new comment
DELETE /comments/{id}                [User+]       Soft-delete own comment
PUT    /admin/comments/{id}/pin      [Admin]       Pin comment as official response
DELETE /admin/comments/{id}          [Admin]       Hard-delete any comment
```

#### DB Trigger — Notify Reporter on New Comment

```sql
CREATE OR REPLACE FUNCTION notify_reporter_on_comment()
RETURNS TRIGGER AS $$
DECLARE
  reporter_id UUID;
BEGIN
  SELECT r.reporter_id INTO reporter_id
  FROM reports r WHERE r.id = NEW.report_id;

  -- Don't notify if the commenter IS the reporter
  IF reporter_id IS NOT NULL AND reporter_id != NEW.user_id THEN
    INSERT INTO notifications (user_id, title, message, type, entity_type, entity_id)
    VALUES (
      reporter_id,
      'New comment on your report',
      'Someone commented on your waste report.',
      'feedback_received',
      'report',
      NEW.report_id
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_comment_insert
AFTER INSERT ON report_comments
FOR EACH ROW EXECUTE FUNCTION notify_reporter_on_comment();
```

#### Frontend: Report Detail Page Enhancement

```
/reports/[id]
  ├── Media viewer + AI detections + feedback form  (existing)
  └── Comments section (new)
      ├── Pinned comment (official response, if any) — shown first with pin icon
      ├── Chronological comment list
      │   └── Each: avatar + display_name + time-ago + body text + Delete (own)
      ├── Comment input box (authenticated users only)
      │   └── 1000 char limit with counter
      └── "Load more" pagination
```

#### RLS

```sql
ALTER TABLE report_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_comments_read" ON report_comments
  FOR SELECT USING (is_deleted = FALSE);

CREATE POLICY "users_own_comments" ON report_comments
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "admins_all_comments" ON report_comments
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );
```

---

### 21.2 Watch Zones

**Problem it solves:** Users and Reporters have no way to monitor a specific area they care about — their neighborhood, a park, a school zone, a river. Currently they would have to manually open the map and check. Watch zones give them automatic, persistent alerts tied to a polygon they draw once.

**How it works:** Users draw a custom polygon on the map (e.g., a neighborhood boundary) and name it ("My Street", "Central Park", "Ward 7"). Whenever a new approved report or hotspot appears inside that polygon, the system checks all watch zones via PostGIS and sends a notification to the zone owner.

#### Table: `watch_zones`

```sql
CREATE TABLE watch_zones (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  name        VARCHAR(100)  NOT NULL,
  -- GeoJSON polygon stored as PostGIS geography
  zone        GEOGRAPHY(POLYGON, 4326) NOT NULL,

  -- Notification preferences for this zone
  notify_new_report  BOOLEAN NOT NULL DEFAULT TRUE,
  notify_new_hotspot BOOLEAN NOT NULL DEFAULT TRUE,

  is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_watch_zones_user_id ON watch_zones(user_id);
CREATE INDEX idx_watch_zones_zone    ON watch_zones USING GIST(zone);
```

#### API Endpoints

```http
GET    /watch-zones             [User+]    List own watch zones
POST   /watch-zones             [User+]    Create zone (GeoJSON polygon + name)
PUT    /watch-zones/{id}        [User+]    Edit zone polygon, name, or preferences
DELETE /watch-zones/{id}        [User+]    Delete a watch zone
```

#### Watch Zone Check (Backend Service)

```python
# Runs inside hotspot_service.py and report approval handler
# Checks all active watch zones that contain the new report's location

async def notify_watch_zone_owners(lat: float, lng: float, entity_type: str, entity_id: UUID):
    """
    Find all watch zones that contain (lat, lng).
    Send a notification to each zone owner.
    """
    point = f"ST_SetSRID(ST_MakePoint({lng}, {lat}), 4326)"
    zones = supabase.rpc(
        "get_zones_containing_point",
        {"point_lat": lat, "point_lng": lng}
    ).execute()

    for zone in zones.data:
        if zone["user_id"] == submitter_id:
            continue  # don't notify the person who submitted it
        await notification_service.send(
            user_id=zone["user_id"],
            title=f"New activity in '{zone['name']}'",
            message=f"A new {entity_type} was detected in your watch zone.",
            type="hotspot_alert",
            entity_type=entity_type,
            entity_id=entity_id
        )
```

```sql
-- PostGIS function used by the service
CREATE OR REPLACE FUNCTION get_zones_containing_point(point_lat FLOAT, point_lng FLOAT)
RETURNS TABLE(id UUID, user_id UUID, name TEXT) AS $$
  SELECT id, user_id, name
  FROM watch_zones
  WHERE is_active = TRUE
    AND ST_Contains(
      zone::geometry,
      ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)
    );
$$ LANGUAGE sql STABLE;
```

#### Frontend: Watch Zone Drawing UI

```
/watch-zones
  ├── Map with Leaflet.draw plugin
  ├── "Draw Zone" button → polygon drawing mode
  │   └── Click to add vertices, double-click to close
  ├── On save: POST /watch-zones with GeoJSON + name input
  ├── Existing zones rendered as semi-transparent overlays
  │   └── Click zone → edit / delete options
  └── Toggle: notify for new reports / new hotspots per zone
```

#### RLS

```sql
ALTER TABLE watch_zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_zones" ON watch_zones
  FOR ALL USING (user_id = auth.uid());
```

---

### 21.3 Reporter Trust Tiers & Badges

**Problem it solves:** As the platform grows, Admins cannot manually review every single submitted report. The platform will bottleneck. A trust system solves this: Reporters who have proven themselves accurate over time earn the ability to have their reports auto-published, bypassing the Admin queue. This scales the operation without compromising quality.

**How it works:** Every Reporter accumulates trust points through actions on the platform. Points determine their tier. Gold and Verified Reporters bypass the `pending` status — their reports go directly to `approved` and their map pin appears immediately.

#### Trust Tier Thresholds

| Tier | Points Required | Badge Color | Auto-Approve |
|---|---|---|---|
| Bronze | 0 | 🟤 | No — Admin review required |
| Silver | 25 | ⚪ | No — Admin review required |
| Gold | 75 | 🟡 | Yes — published immediately |
| Verified | 200 | 🔵 | Yes — published + flagged for spot-check |

#### Point Award Rules

| Action | Points Awarded |
|---|---|
| Report approved by Admin | +3 |
| Report rejected by Admin | −1 |
| Cleanup job completed | +5 |
| Positive feedback received on a detection (is_correct=true) | +1 |
| Negative feedback received on a detection (is_correct=false) | −1 |
| No activity for 90 days | 0 (no decay, but no gain) |

#### Schema Addition to `users` Table

```sql
-- Add trust columns to existing users table
ALTER TABLE users ADD COLUMN trust_points   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN trust_tier     VARCHAR(20) NOT NULL DEFAULT 'bronze'
  CHECK (trust_tier IN ('bronze', 'silver', 'gold', 'verified'));
```

#### Table: `reporter_badges`

```sql
CREATE TABLE reporter_badges (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  badge_key   VARCHAR(50)   NOT NULL,    -- internal identifier
  badge_name  VARCHAR(100)  NOT NULL,    -- display name
  badge_icon  VARCHAR(10)   NOT NULL,    -- emoji
  description TEXT,

  awarded_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),

  UNIQUE(user_id, badge_key)
);

CREATE INDEX idx_badges_user_id ON reporter_badges(user_id);
```

#### Badge Definitions

| badge_key | badge_name | Icon | Condition |
|---|---|---|---|
| `first_report` | First Report | 📍 | Submitted first report |
| `first_approval` | Approved! | ✅ | First report approved |
| `10_reports` | Active Reporter | 🔟 | 10 approved reports |
| `50_reports` | Field Expert | 🏅 | 50 approved reports |
| `100_reports` | Waste Warrior | 🌟 | 100 approved reports |
| `first_cleanup` | Cleanup Crew | 🧹 | First cleanup completed |
| `10_cleanups` | Cleanup Champion | 🏆 | 10 cleanups completed |
| `hotspot_hunter` | Hotspot Hunter | 🔥 | Reported in 5+ different hotspots |
| `silver_tier` | Silver Reporter | ⚪ | Reached Silver tier |
| `gold_tier` | Gold Reporter | 🟡 | Reached Gold tier |
| `verified` | Verified Reporter | 🔵 | Reached Verified tier |

#### DB Trigger — Trust Point Update and Auto-Approval

```sql
CREATE OR REPLACE FUNCTION update_trust_on_report_review()
RETURNS TRIGGER AS $$
DECLARE
  new_points INTEGER;
  new_tier   VARCHAR(20);
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    UPDATE users
    SET trust_points = trust_points + 3
    WHERE id = NEW.reporter_id
    RETURNING trust_points INTO new_points;

    -- Recalculate tier
    new_tier := CASE
      WHEN new_points >= 200 THEN 'verified'
      WHEN new_points >= 75  THEN 'gold'
      WHEN new_points >= 25  THEN 'silver'
      ELSE 'bronze'
    END;

    UPDATE users SET trust_tier = new_tier WHERE id = NEW.reporter_id;

  ELSIF NEW.status = 'rejected' AND OLD.status != 'rejected' THEN
    UPDATE users
    SET trust_points = GREATEST(0, trust_points - 1)
    WHERE id = NEW.reporter_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_report_trust_update
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION update_trust_on_report_review();
```

```sql
-- Auto-approve submissions from Gold+ reporters
CREATE OR REPLACE FUNCTION auto_approve_trusted_reporter()
RETURNS TRIGGER AS $$
DECLARE
  reporter_tier VARCHAR(20);
BEGIN
  SELECT trust_tier INTO reporter_tier FROM users WHERE id = NEW.reporter_id;

  IF reporter_tier IN ('gold', 'verified') THEN
    NEW.status := 'approved';
    NEW.review_note := 'Auto-approved: trusted reporter (tier: ' || reporter_tier || ')';
    NEW.reviewed_at := now();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER before_report_insert_auto_approve
BEFORE INSERT ON reports
FOR EACH ROW EXECUTE FUNCTION auto_approve_trusted_reporter();
```

#### API Endpoints

```http
GET    /reporter/me/trust          [Reporter+]   Own tier, points, history
GET    /reporter/me/badges         [Reporter+]   Own earned badges
GET    /reporter/{id}/public       [Public]      Public reporter profile (tier + badges)
GET    /admin/trust/reporters      [Admin]       All reporters by trust score
PUT    /admin/trust/{user_id}      [Admin]       Override tier manually
```

#### Frontend: Reporter Profile Page

```
/profile  (Reporter view)
  ├── Trust tier badge (Bronze/Silver/Gold/Verified chip with icon)
  ├── Points progress bar: "47 / 75 points to Gold"
  ├── Badge showcase grid (all earned badges with icons and dates)
  ├── Stats: total reports, approval rate, cleanups done
  └── "How to earn more points" collapsible guide
```

#### RLS

```sql
ALTER TABLE reporter_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_badges_read" ON reporter_badges
  FOR SELECT USING (TRUE);

CREATE POLICY "system_insert_badges" ON reporter_badges
  FOR INSERT WITH CHECK (TRUE);  -- backend service inserts, users cannot self-award
```

---

### 21.4 Cleanup Campaigns

**Problem it solves:** Individual cleanup requests handle single hotspots. But real environmental organizations run coordinated community events — "World Environment Day Cleanup", "Coastal Cleanup Week", "City River Drive". The platform needs to support these group efforts, show upcoming events, let people register, and track the collective impact.

**How it works:** Admins create campaigns with a name, description, date range, and a target geographic area. Users and Reporters join as participants. During the campaign window, any report submitted by a participant within the campaign area is automatically linked to the campaign. When the campaign closes, the total waste detected and removed is tallied.

#### Tables

```sql
CREATE TABLE cleanup_campaigns (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by      UUID          NOT NULL REFERENCES users(id),

  name            VARCHAR(200)  NOT NULL,
  description     TEXT,
  banner_url      VARCHAR(512),         -- Optional campaign poster image

  -- Target area (GeoJSON polygon, same as watch_zones)
  area            GEOGRAPHY(POLYGON, 4326) NOT NULL,
  area_name       VARCHAR(200),          -- Human-readable area name

  -- Timeline
  starts_at       TIMESTAMPTZ   NOT NULL,
  ends_at         TIMESTAMPTZ   NOT NULL,

  -- Status
  status          VARCHAR(20)   NOT NULL DEFAULT 'upcoming'
                                CHECK (status IN ('upcoming', 'active', 'completed', 'cancelled')),

  -- Final impact (populated on campaign close)
  total_participants  INTEGER   DEFAULT 0,
  total_reports       INTEGER   DEFAULT 0,
  total_waste_kg      FLOAT     DEFAULT 0,
  total_cleanups      INTEGER   DEFAULT 0,

  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_campaigns_status    ON cleanup_campaigns(status);
CREATE INDEX idx_campaigns_starts_at ON cleanup_campaigns(starts_at);
CREATE INDEX idx_campaigns_area      ON cleanup_campaigns USING GIST(area);

-- -------------------------------------------------------

CREATE TABLE campaign_participants (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id  UUID         NOT NULL REFERENCES cleanup_campaigns(id) ON DELETE CASCADE,
  user_id      UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  joined_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  reports_submitted INTEGER NOT NULL DEFAULT 0,   -- incremented on each campaign report

  UNIQUE(campaign_id, user_id)
);

CREATE INDEX idx_participants_campaign ON campaign_participants(campaign_id);
CREATE INDEX idx_participants_user     ON campaign_participants(user_id);
```

#### Campaign Report Linking

When a Reporter submits a report and is a participant in an active campaign whose area contains the report's coordinates, the report is automatically linked to the campaign.

```sql
-- Add campaign_id column to reports table
ALTER TABLE reports ADD COLUMN campaign_id UUID REFERENCES cleanup_campaigns(id) ON DELETE SET NULL;
CREATE INDEX idx_reports_campaign_id ON reports(campaign_id);
```

```python
# In report submission handler (backend/app/routers/reports.py)
async def link_report_to_campaign(reporter_id: UUID, lat: float, lng: float) -> Optional[UUID]:
    """Check if reporter is in an active campaign whose area contains this report location."""
    result = supabase.rpc("find_active_campaign_for_reporter", {
        "reporter_id": str(reporter_id),
        "point_lat": lat,
        "point_lng": lng
    }).execute()
    return result.data[0]["campaign_id"] if result.data else None
```

```sql
CREATE OR REPLACE FUNCTION find_active_campaign_for_reporter(
  reporter_id UUID, point_lat FLOAT, point_lng FLOAT
)
RETURNS TABLE(campaign_id UUID) AS $$
  SELECT cc.id AS campaign_id
  FROM cleanup_campaigns cc
  JOIN campaign_participants cp ON cp.campaign_id = cc.id
  WHERE cp.user_id = reporter_id
    AND cc.status = 'active'
    AND cc.starts_at <= now()
    AND cc.ends_at >= now()
    AND ST_Contains(
      cc.area::geometry,
      ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)
    )
  LIMIT 1;
$$ LANGUAGE sql STABLE;
```

#### API Endpoints

```http
GET    /campaigns                  [Public]     Upcoming + active campaigns
GET    /campaigns/{id}             [Public]     Campaign detail + participant count + impact
POST   /campaigns/{id}/join        [User+]      Join a campaign
DELETE /campaigns/{id}/leave       [User+]      Leave a campaign (before start only)
GET    /campaigns/{id}/leaderboard [Public]     Participants ranked by reports submitted

POST   /admin/campaigns            [Admin]      Create campaign (name, area GeoJSON, dates)
PUT    /admin/campaigns/{id}       [Admin]      Edit details
PUT    /admin/campaigns/{id}/close [Admin]      Close + compute final stats
DELETE /admin/campaigns/{id}       [Admin]      Cancel campaign
GET    /admin/campaigns/{id}/participants  [Admin]  Full participant list
```

#### Frontend Pages

```
/campaigns          → Campaign discovery page
                       "Upcoming" section: join button, countdown timer
                       "Active Now" section: live participant count, reports today
                       "Past" section: final impact stats (kg, participants, reports)

/campaigns/[id]     → Campaign detail page
                       Banner image, description, target area map overlay
                       Dates + countdown
                       "Join Campaign" CTA button
                       Live stats: participants registered, reports submitted today,
                                   waste detected so far
                       Leaderboard: top reporters by submissions
                       Report feed: latest submissions within campaign area

/admin/campaigns    → Campaign management board
                       Create, edit, monitor, close campaigns
                       Per-campaign: participant list, report list, auto-computed impact
```

#### RLS

```sql
ALTER TABLE cleanup_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_campaigns_read" ON cleanup_campaigns
  FOR SELECT USING (status != 'cancelled');

CREATE POLICY "admins_manage_campaigns" ON cleanup_campaigns
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "users_own_participation" ON campaign_participants
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "public_participant_count" ON campaign_participants
  FOR SELECT USING (TRUE);
```

---

### 21.5 Environmental Impact Log

**Problem it solves:** The platform detects waste and organizes cleanups — but there is no visible measurement of actual environmental benefit. Without numbers, the project is invisible to funders, municipalities, and the public. A live impact counter ("We've removed 4,821 kg of waste") makes the work tangible and shareable.

**How it works:** Every time a cleanup request is marked as completed, a row is inserted into `impact_log` with the actual waste collected. A materialized view aggregates these rows into platform-wide totals. The public homepage displays a live impact counter. Admins see a breakdown by area, campaign, and time period.

#### Table: `impact_log`

```sql
CREATE TABLE impact_log (
  id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  cleanup_request_id  UUID          UNIQUE NOT NULL REFERENCES cleanup_requests(id) ON DELETE CASCADE,
  campaign_id         UUID          REFERENCES cleanup_campaigns(id) ON DELETE SET NULL,
  reporter_id         UUID          NOT NULL REFERENCES users(id),

  -- Measured impact
  waste_kg            FLOAT         NOT NULL DEFAULT 0,  -- kg of waste removed
  area_cleaned_sqm    FLOAT,                             -- optional: square meters covered
  bags_collected      INTEGER,                           -- optional: bag count
  primary_class       VARCHAR(100),                      -- most common waste type removed

  -- Location snapshot (denormalized from hotspot)
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  address             VARCHAR(512),

  logged_at           TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX idx_impact_reporter_id  ON impact_log(reporter_id);
CREATE INDEX idx_impact_campaign_id  ON impact_log(campaign_id);
CREATE INDEX idx_impact_logged_at    ON impact_log(logged_at DESC);
```

#### Materialized View: Cumulative Platform Impact

```sql
CREATE MATERIALIZED VIEW platform_impact AS
SELECT
  COUNT(*)                              AS total_cleanups,
  COALESCE(SUM(waste_kg), 0)            AS total_waste_kg,
  COALESCE(SUM(area_cleaned_sqm), 0)    AS total_area_sqm,
  COALESCE(SUM(bags_collected), 0)      AS total_bags,

  -- Environmental conversions
  -- Average plastic bottle weighs ~25g, so waste_kg / 0.025
  ROUND((COALESCE(SUM(waste_kg), 0) / 0.025)::numeric, 0) AS plastic_bottles_equivalent,

  -- CO₂: producing 1 kg of plastic emits ~6 kg CO₂-eq (rough estimate)
  ROUND((COALESCE(SUM(waste_kg), 0) * 6)::numeric, 1)     AS co2_kg_equivalent

FROM impact_log;

-- Refresh when a new cleanup is logged
-- (scheduled job every 15 min, or triggered manually)
```

#### DB Trigger — Auto-Insert Impact Log on Cleanup Completion

```sql
CREATE OR REPLACE FUNCTION log_impact_on_completion()
RETURNS TRIGGER AS $$
DECLARE
  hotspot_lat  DOUBLE PRECISION;
  hotspot_lng  DOUBLE PRECISION;
  hotspot_addr VARCHAR(512);
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    -- Fetch hotspot coordinates
    SELECT ph.latitude, ph.longitude, ph.address
    INTO hotspot_lat, hotspot_lng, hotspot_addr
    FROM pollution_hotspots ph
    WHERE ph.id = NEW.hotspot_id;

    INSERT INTO impact_log (
      cleanup_request_id, reporter_id, campaign_id,
      waste_kg, latitude, longitude, address
    )
    SELECT
      NEW.id,
      NEW.assigned_to,
      r.campaign_id,
      COALESCE(NEW.actual_waste, 0),
      hotspot_lat, hotspot_lng, hotspot_addr
    FROM cleanup_requests cr
    LEFT JOIN reports r ON r.id = (
      SELECT id FROM reports WHERE location && ST_Buffer(
        ST_SetSRID(ST_MakePoint(hotspot_lng, hotspot_lat), 4326)::geometry, 0.002
      ) LIMIT 1
    )
    WHERE cr.id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_cleanup_log_impact
AFTER UPDATE OF status ON cleanup_requests
FOR EACH ROW EXECUTE FUNCTION log_impact_on_completion();
```

#### API Endpoints

```http
GET    /impact                     [Public]   Cumulative platform impact stats
GET    /impact/timeline            [Public]   Monthly waste removed over time (chart data)
GET    /campaigns/{id}/impact      [Public]   Impact for a specific campaign
GET    /admin/impact               [Admin]    Full breakdown: by area, campaign, reporter
GET    /admin/impact/export        [Admin]    CSV export of full impact_log
```

#### Frontend: Impact Counter (Homepage + Dedicated Page)

```
Homepage hero section — live counters (animated on scroll):
  ├── 🗑️  4,821 kg waste removed
  ├── ♻️  192,840 plastic bottles diverted
  ├── 🌿  28,926 kg CO₂-equivalent saved
  └── 🧹  347 successful cleanups

/impact  (dedicated page)
  ├── Large animated counter cards (above)
  ├── Monthly bar chart: kg removed per month
  ├── Map heatmap: where most waste has been collected
  ├── Top cleanup campaigns by waste removed
  └── "Share Impact" button (generate shareable card image)
```

#### RLS

```sql
ALTER TABLE impact_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_impact_read" ON impact_log
  FOR SELECT USING (TRUE);

CREATE POLICY "system_insert_impact" ON impact_log
  FOR INSERT WITH CHECK (TRUE);  -- inserted by DB trigger only
```

---

### 21.6 Duplicate Report Detection

**Problem it solves:** In a real city-wide deployment, the same pile of garbage is often reported by multiple people — neighbors, commuters, students. Every duplicate inflates the hotspot severity score and creates noise in the Admin review queue. Without deduplication, hotspots become misleading and Admins waste time reviewing the same location repeatedly.

**How it works:** When a Reporter submits a new report, the backend checks whether any existing approved report within a configurable radius (default 50 m) has the same primary detected class. If a match is found, the new report is flagged as a potential duplicate and its `duplicate_of` field is set. The Admin can confirm the merge (the duplicate is hidden from the map but its data contributes to the hotspot) or dismiss the flag (they are separate incidents).

#### Schema Addition to `reports` Table

```sql
-- Self-referential duplicate link on the existing reports table
ALTER TABLE reports ADD COLUMN duplicate_of       UUID REFERENCES reports(id) ON DELETE SET NULL;
ALTER TABLE reports ADD COLUMN duplicate_flagged  BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reports ADD COLUMN duplicate_reviewed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_reports_duplicate_of      ON reports(duplicate_of);
CREATE INDEX idx_reports_duplicate_flagged ON reports(duplicate_flagged) WHERE duplicate_flagged = TRUE;
```

#### Duplicate Detection Service

```python
# backend/app/services/duplicate_service.py

DUPLICATE_RADIUS_METERS = 50  # configurable via env

async def check_for_duplicates(
    report_id: UUID, lat: float, lng: float, primary_class: str
) -> Optional[UUID]:
    """
    Find an existing approved report within DUPLICATE_RADIUS_METERS
    that has the same primary detected class.
    Returns the original report's UUID if a duplicate is found.
    """
    result = supabase.rpc("find_nearby_same_class_report", {
        "point_lat": lat,
        "point_lng": lng,
        "class_name": primary_class,
        "radius_m": DUPLICATE_RADIUS_METERS,
        "exclude_id": str(report_id)
    }).execute()

    if result.data:
        original_id = result.data[0]["id"]
        # Flag the new report
        supabase.table("reports").update({
            "duplicate_of": str(original_id),
            "duplicate_flagged": True
        }).eq("id", str(report_id)).execute()

        # Notify admin
        await notification_service.broadcast_to_admins(
            title="Potential duplicate report flagged",
            message=f"A new submission may be a duplicate of report #{original_id[:8]}.",
            type="feedback_received",
            entity_type="report",
            entity_id=report_id
        )
        return original_id
    return None
```

```sql
CREATE OR REPLACE FUNCTION find_nearby_same_class_report(
  point_lat FLOAT, point_lng FLOAT,
  class_name VARCHAR, radius_m FLOAT,
  exclude_id UUID
)
RETURNS TABLE(id UUID, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION) AS $$
  SELECT r.id, r.latitude, r.longitude
  FROM reports r
  WHERE r.status = 'approved'
    AND r.primary_class = class_name
    AND r.id != exclude_id
    AND ST_DWithin(
      r.location,
      ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)::geography,
      radius_m
    )
  ORDER BY r.location <-> ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)::geography
  LIMIT 1;
$$ LANGUAGE sql STABLE;
```

#### API Endpoints

```http
GET    /admin/duplicates              [Admin]   All reports with duplicate_flagged=true
PUT    /admin/duplicates/{id}/merge   [Admin]   Confirm: hide from map, link to original
PUT    /admin/duplicates/{id}/dismiss [Admin]   Not a duplicate: clear flag, publish normally
```

#### Admin Duplicate Review UI

```
/admin/duplicates
  ├── Table of flagged duplicate reports
  │   Each row: thumbnail | address | class | confidence | "possible duplicate of" link
  ├── Click row → side-by-side comparison panel
  │   ├── Left: Original report (map pin, image, detections)
  │   └── Right: New duplicate candidate (map pin, image, detections)
  │       ├── Distance shown: "42 m apart"
  │       └── Same class badge
  ├── Actions:
  │   ├── "Confirm Merge" → duplicate hidden from map, data attributed to original
  │   └── "Not a Duplicate" → both reports published independently
  └── Hotspot is NOT inflated by duplicate count (merge deducts from score)
```

#### Duplicate Impact on Hotspot Score

```sql
-- Exclude duplicate reports from hotspot severity calculation
-- In hotspot_service query:
WHERE reports.status = 'approved'
  AND (reports.duplicate_of IS NULL OR reports.duplicate_reviewed = FALSE)
-- Only count confirmed non-duplicates and unreviewed ones
```

#### RLS

```sql
-- Duplicate admin columns are visible to admins only
-- Regular RLS on reports table already covers this (admins see all, public sees approved only)
-- No separate policy needed — covered by existing reports RLS
```

---

## 22. Optimal Team Development Sequence

When building a complex, AI-integrated, full-stack application like WasteVision AI, the development team must execute in a strict, layered sequence. Attempting to build frontend pages before the database schema is locked, or trying to deploy the ML model before basic API routing is set up, will result in blockers.

Here is the recommended phase-by-phase execution flow for the development team:

### Phase 1: Database & Foundation (The "Basement")
*Who is working:* Backend Engineers, Database Admins
* **Step 1:** Set up the Supabase Project environment.
* **Step 2:** Execute SQL scripts to create **Core Tables** (`users`, `reports`, `detections`, `map_pins`). 
* **Step 3:** Set up Auth (register/login rules) and Row Level Security (RLS) for the core tables.
* **Step 4:** Configure Supabase Storage buckets for `waste-media` and link to the DB.
* *Goal:* The data structure is locked. The backend team can start writing APIs knowing exactly what the frontend will send and receive.

### Phase 2: ML Engine & FastAPI Core (The "Brain")
*Who is working:* ML Engineers, Backend Engineers
* **Step 1:** Set up the Python FastAPI project structure and routing architecture.
* **Step 2:** Integrate the physical `YOLOv8m` object detection loop into a temporary `POST /detect` API endpoint. 
* **Step 3:** Optimize the API so the AI can ingest `multipart/form-data` uploads properly and return JSON bounding boxes without crashing.
* **Step 4:** Build the core CRUD API endpoints for reports — saving the AI's detection data into the `detections` table when a report is fully submitted.
* *Goal:* The server can receive an image, run AI inference, extract the data, and store the result persistently in the database.

### Phase 3: Minimum Viable Frontend (The "Skeleton")
*Who is working:* Frontend Engineers
* **Step 1:** Setup the Next.js app layout, configuration, and basic navigation routing.
* **Step 2:** Build the Authentication Pages (Login / Signup) and wire them to Supabase Auth.
* **Step 3:** Build the `/submit` report flow. A user uploads an image, the frontend talks to `POST /detect`, renders the AI preview, captures GPS, and finalizes the `POST /report/submit`.
* **Step 4:** Integrate the interactive map (`Leaflet`). Build the basic `/map` page, rendering coordinates by fetching from the backend `map_pins` endpoint.
* *Goal:* The MVP loop is complete. A user can log in, take a picture of trash, the AI detects it, and it pinpoints on a live map.

### Phase 4: Automated Workflows (The "Nervous System")
*Who is working:* Backend Engineers
* **Step 1:** Implement the "Production Tables": `pollution_hotspots`, `cleanup_requests`, `notifications`.
* **Step 2:** Write the massive **Database Triggers** (e.g., auto-calculate Hotspot severity when a report is approved, auto-log impact).
* **Step 3:** Wire up the backend spatial logic (`PostGIS`) needed for Hotspot radius clustering.
* *Goal:* The database becomes algorithmic. It clusters random report pins into organized hotspots and generates automated notifications/cleanup alerts.

### Phase 5: Admin & Operator Dashboards (The "Control Room")
*Who is working:* Full-Stack Engineers
* **Step 1:** Build the Admin UI layouts in Next.js (`/admin`).
* **Step 2:** Create the internal queues: Report Approval Queue, User Management, and Hotspot Setup.
* **Step 3:** Build the **Model Management** dashboard allowing admins to upload new AI weights via the UI and hot-swap the active model version.
* **Step 4:** Wire the real-time Notification Bell in the frontend via Supabase Realtime WebSockets so Admins/Reporters see instant assignments.
* *Goal:* Operations are unified. Moderators have full governance over user actions, cleanup tasks, and active AI models.

### Phase 6: Advanced Capabilities & Edge Rules (The "Muscle")
*Who is working:* Full-Stack Engineers
* **Step 1:** Code out the **Reporter Trust Tier System** rules so high-tier reporters are auto-approved.
* **Step 2:** Implement **Duplicate Report Logic** to prevent duplicate images from artificially inflating hotspots.
* **Step 3:** Program the **Watch Zones** interface relying on PostGIS polygon checking.
* **Step 4:** Implement **Cleanup Campaign** logic and the **Environmental Impact Log**.
* *Goal:* The app is highly scalable. Trusted members ease moderator bottlenecks, communities can coordinate, and data duplication is structurally repressed.

### Phase 7: Polish & Deployment (The "Paint")
*Who is working:* DevOps, UX Engineers
* **Step 1:** Deep styling pass. Enhance UX across all breakpoints—ensure dynamic animations, gradient overlays, and complex map interactions look state-of-the-art specifically on mobile devices (as field reporters are strictly on mobile).
* **Step 2:** System security hardening: Rate Limiting (`slowapi`), proper CORS rules on the backend, ensuring JSON Web Tokens are HTTP-only.
* **Step 3:** Build pipelines to deploy FastAPI to a compute platform (Render/AWS/Railway) and the Next.js frontend to Vercel/Netlify.
* *Goal:* Code freeze, field testing, and scaling to production traffic.

---

## 23. Complete Page-by-Page Specifications

This section defines every frontend page in detail — its purpose, layout, UI components, user-facing functions, API calls, and navigation. Pages are listed in user-journey order starting from the landing page.

---

### 23.1 Landing Page — `/`

**Access:** Public (no auth required)
**Role:** First impression + quick AI detection tool for visitors

#### Layout

```
┌─────────────────────────────────────────────────┐
│  NAVBAR  (Logo | Nav Links | Login / Sign Up)   │
├─────────────────────────────────────────────────┤
│  HERO SECTION                                   │
│    Headline: "AI-Powered Waste Detection"       │
│    Subline: mission statement (1–2 sentences)   │
│    CTA Buttons: [Explore Map]  [Report Waste]   │
│    Background: animated gradient / earth visual │
├─────────────────────────────────────────────────┤
│  LIVE STATS BAR  (auto-refreshed every 60s)     │
│    Total Reports | Active Hotspots |            │
│    Cleanups Completed | Objects Detected        │
├─────────────────────────────────────────────────┤
│  QUICK DETECT WIDGET                            │
│    Drag-and-drop / click-to-upload image area   │
│    "Try the AI" label — no login required       │
│    Upload → POST /detect → show results inline  │
│    Detection result: class chips + confidence   │
│    Bounding box overlay on the uploaded image   │
│    CTA: "Submit a full report" → /submit        │
├─────────────────────────────────────────────────┤
│  HOW IT WORKS  (3-step icon strip)              │
│    1. Upload Photo  2. AI Detects  3. Map Pin   │
├─────────────────────────────────────────────────┤
│  RECENT ACTIVITY FEED  (last 5 approved reports)│
│    Thumbnail | Location | Class | Time ago      │
│    "View all on map →"                          │
├─────────────────────────────────────────────────┤
│  FOOTER  (links, GitHub, version, legal)        │
└─────────────────────────────────────────────────┘
```

#### Components

| Component | Purpose |
|---|---|
| `HeroSection` | Headline, subline, two CTA buttons |
| `LiveStatsBar` | Four auto-refreshing platform counters |
| `QuickDetectWidget` | Drag-drop upload + inline AI result display |
| `DetectionResultCard` | Shows detected class chips + confidence + bounding box overlay |
| `HowItWorksStrip` | 3-step explainer icons |
| `RecentActivityFeed` | Last 5 approved report cards |

#### Functions / User Actions

| Action | Trigger | Behaviour |
|---|---|---|
| Upload image | Drag-drop or click on widget | Sends `POST /detect`, shows spinner, then renders result inline |
| Click "Explore Map" | CTA button | Navigate to `/map` |
| Click "Report Waste" | CTA button | Navigate to `/submit` (redirect to login if not authenticated) |
| Click recent activity card | Click | Navigate to `/reports/[id]` |
| Click "View all on map" | Link | Navigate to `/map` |

#### API Calls

```
GET  /stats/public         → populate LiveStatsBar on mount + every 60 s
POST /detect               → triggered by file upload in QuickDetectWidget
GET  /reports?limit=5      → populate RecentActivityFeed
```

#### State

```typescript
imageFile: File | null
isDetecting: boolean
detectionResult: DetectionResult | null
recentReports: Report[]
platformStats: PublicStats
```

---

### 23.2 Login Page — `/auth/login`

**Access:** Public (redirect to `/` if already authenticated)

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR (minimal — logo only)            │
├──────────────────────────────────────────┤
│  CENTERED CARD                           │
│    Logo / App name                       │
│    Heading: "Welcome back"               │
│    Email input                           │
│    Password input + show/hide toggle     │
│    "Forgot password?" link               │
│    [Log In] button (primary, full-width) │
│    Divider: "or"                         │
│    Google OAuth button (optional future) │
│    "Don't have an account? Sign up →"   │
│    Error banner (wrong credentials, etc) │
└──────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Submit login form | Click [Log In] or Enter | `POST /auth/login` → store JWT in httpOnly cookie → redirect based on role |
| Forgot password | Link click | Navigate to `/auth/forgot-password` (Supabase email reset) |
| Sign up link | Link click | Navigate to `/auth/signup` |
| Role-based redirect after login | After successful login | `admin` → `/admin`, `reporter` → `/submit`, `user` → `/map` |

#### API Calls

```
POST /auth/login   { email, password }
  → Returns: { access_token, refresh_token, user: { id, role } }
  → On 401: show "Invalid email or password"
  → On 403 (suspended): show "Account suspended. Contact support."
```

#### Validation

- Email: valid format, non-empty
- Password: non-empty, min 8 chars
- Form is disabled while request in flight
- "Log In" button shows spinner while loading

---

### 23.3 Signup Page — `/auth/signup`

**Access:** Public (redirect to `/` if already authenticated)

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR (minimal — logo only)            │
├──────────────────────────────────────────┤
│  CENTERED CARD                           │
│    Heading: "Create your account"        │
│    Full name input                       │
│    Email input                           │
│    Password input + confirm password     │
│    Role selector:                        │
│      ○ Public User  (default)            │
│      ○ Field Reporter                    │
│        └─ Info tooltip: explains role    │
│    Terms & Privacy checkbox              │
│    [Create Account] button               │
│    "Already have an account? Log in →"  │
│    Error banner                          │
└──────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Submit signup | Click [Create Account] | `POST /auth/signup` → auto-login → redirect based on chosen role |
| Role info tooltip | Hover/click info icon | Inline popover explaining Reporter vs User capabilities |
| Login link | Link click | Navigate to `/auth/login` |

#### API Calls

```
POST /auth/signup   { email, password, full_name, role: 'user' | 'reporter' }
  → Creates Supabase Auth user
  → Inserts row in users table (trigger)
  → Inserts row in analytics table (trigger)
  → Returns: { access_token, user }
  → On 409 (email taken): show "An account with this email already exists"
```

#### Validation

- Full name: non-empty
- Email: valid format, unique (checked server-side)
- Password: min 8 chars, at least 1 number
- Confirm password: must match
- Terms checkbox: must be checked

---

### 23.4 Forgot Password — `/auth/forgot-password`

**Access:** Public

#### Layout

```
Centered card:
  Heading: "Reset your password"
  Email input
  [Send Reset Link] button
  Success state: "Check your inbox — a reset link has been sent."
  Back to login link
```

#### API Calls

```
POST /auth/forgot-password   { email }
  → Supabase sends password reset email
  → Always show success message (do not reveal if email exists)
```

---

### 23.5 About Page — `/about`

**Access:** Public
**Current Status:** Implemented (but to be enhanced)

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR                                  │
├──────────────────────────────────────────┤
│  MISSION STATEMENT section               │
├──────────────────────────────────────────┤
│  THE AI MODEL section                    │
│    Model name, architecture, mAP stats   │
│    Class descriptions with color chips   │
│    Training history table                │
│    Model version history (all versions)  │
├──────────────────────────────────────────┤
│  TECHNOLOGY STACK section                │
│    Backend / Frontend / Infra cards      │
├──────────────────────────────────────────┤
│  DATASET section                         │
│    Source, annotation tool, class counts │
├──────────────────────────────────────────┤
│  TEAM / CONTRIBUTORS section             │
├──────────────────────────────────────────┤
│  FOOTER                                  │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /models/public     → Display model version history table
GET /stats/public      → Show current platform stats in context
```

---

### 23.6 Interactive Map — `/map`

**Access:** Public (viewing only); login required to submit feedback or create watch zones

#### Layout

```
┌──────────────────────────────────────────────────────────┐
│  NAVBAR                                                  │
├──────────────────────────────────────────────────────────┤
│  FILTER BAR (sticky top)                                 │
│    Class filter: All | Plastic Bottle | Plastic Bag |    │
│                  General Waste                           │
│    Severity: All | Low | Medium | High | Critical        │
│    Date: Last 24h | 7d | 30d | All time                 │
│    Toggles: [Heatmap] [Hotspot Zones] [Cleanup Status]  │
├─────────────────┬────────────────────────────────────────┤
│  SIDE PANEL     │  MAP CANVAS (Leaflet, full height)     │
│  (collapsible)  │                                        │
│                 │  Report pins (color = class)           │
│  Appears when   │  Hotspot circles (color = severity)    │
│  user clicks a  │  Cleanup checkmark icons               │
│  pin or hotspot │  Heatmap layer (toggleable)            │
│                 │                                        │
│  Report detail: │  [+] zoom  [-] zoom                   │
│    Thumbnail    │  [⌖] locate me button                 │
│    Class chips  │                                        │
│    Severity     │                                        │
│    Description  │                                        │
│    Date         │                                        │
│    Feedback btn │                                        │
│                 │                                        │
│  Hotspot detail:│                                        │
│    Severity score│                                       │
│    Report count │                                        │
│    Waste count  │                                        │
│    Cleanup badge│                                        │
│    [View Reports]│                                       │
└─────────────────┴────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Click report pin | Map click | Opens side panel with report detail |
| Click hotspot circle | Map click | Opens side panel with hotspot detail |
| Toggle heatmap | Toggle switch | Shows/hides density heatmap layer |
| Toggle hotspot zones | Toggle | Shows/hides hotspot circle overlays |
| Filter by class | Filter bar | Re-fetches pins with `?class=` param |
| Filter by severity | Filter bar | Re-fetches with `?severity=` param |
| Filter by date | Filter bar | Re-fetches with `?from=` param |
| Click "Locate me" | Button | Browser geolocation → pan map to user |
| Click "View Reports" in hotspot panel | Button | Navigate to `/hotspots/[id]` |
| Click "Feedback" in report panel | Button (auth required) | Opens `FeedbackForm` inline or redirects to `/reports/[id]` |
| Create watch zone | Draw tool (auth required) | Draws polygon → save as new watch zone |

#### API Calls

```
GET /map/pins?class=&severity=&from=     → Report pin coordinates + metadata
GET /map/hotspots                        → Hotspot zone circles
GET /map/heatmap                         → Heatmap density grid
```

---

### 23.7 Report Submission — `/submit`

**Access:** Reporter, Admin (redirect to login if unauthenticated; redirect to `/` with error if User role)

#### Multi-Step Layout

```
STEP INDICATOR:  [1. Upload] → [2. Location] → [3. Details] → [4. Preview]

Step 1 — Upload & AI Analysis
  ┌─────────────────────────────────────────┐
  │  Upload zone (image or video)           │
  │  Drag-drop or click to browse           │
  │  Accepted: JPG, PNG, WEBP, MP4, MOV    │
  │  Max size shown (15 MB image / 100 MB  │
  │  video)                                │
  │                                        │
  │  After upload:                         │
  │    Thumbnail preview                   │
  │    Spinner: "Analyzing with AI..."     │
  │    Result: Detection chips             │
  │      [plastic_bottle ×2  87%]          │
  │      [general_waste ×1   63%]          │
  │    Bounding box overlay on image       │
  │    "No waste detected" state if 0 objs │
  │                                        │
  │  [Next →] button (enabled after upload)│
  └─────────────────────────────────────────┘

Step 2 — Location
  ┌─────────────────────────────────────────┐
  │  Mini embedded Leaflet map              │
  │  [Use my GPS location] button           │
  │    → Browser geolocation → drop pin     │
  │  Draggable pin on map                  │
  │  Coordinates display (lat, lng)         │
  │  Reverse-geocoded address display       │
  │  "Location not set" validation error   │
  │  [← Back] [Next →]                    │
  └─────────────────────────────────────────┘

Step 3 — Report Details
  ┌─────────────────────────────────────────┐
  │  Description textarea                  │
  │  Severity selector: Low/Med/High/Crit  │
  │  Tags input (comma-separated or chips) │
  │    Suggestions: #plastic #river #road  │
  │  [← Back] [Next →]                    │
  └─────────────────────────────────────────┘

Step 4 — Preview & Submit
  ┌─────────────────────────────────────────┐
  │  Thumbnail + detection summary         │
  │  Map inset with pin                    │
  │  Description preview                   │
  │  Severity badge                        │
  │  Tags list                             │
  │  [← Back] [Submit Report ✓]           │
  │  Success state:                        │
  │    "Report submitted! Under review."   │
  │    [View my reports →]                 │
  └─────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Upload file | Drop or browse | Uploads to temporary storage, calls `POST /detect` |
| Use GPS | Button | `navigator.geolocation.getCurrentPosition()` |
| Drag map pin | Map | Updates lat/lng + reverse-geocodes address |
| Add tags | Input | Chips added on comma/Enter |
| Submit | Step 4 button | `POST /report/submit` → success → navigate to `/my-reports` |
| Step navigation | Back/Next | Validate current step before advancing |

#### API Calls

```
POST /detect                            → Step 1: run AI inference on file
POST /report/submit  {                  → Step 4: submit full report
  media_file, latitude, longitude,
  description, severity, tags
}
```

#### Validation per step

- Step 1: file must be uploaded; file size/type must pass
- Step 2: pin must be dropped (lat/lng not null)
- Step 3: description min 10 chars; severity must be selected
- Step 4: display only — submit button shows spinner while in flight

---

### 23.8 My Reports — `/my-reports`

**Access:** Reporter, Admin

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR                                  │
├──────────────────────────────────────────┤
│  Heading: "My Reports"                   │
│  Stats row: Total | Approved | Rejected  │
│             | Pending                   │
├──────────────────────────────────────────┤
│  Filter: All | Pending | Approved |      │
│          Rejected | Flagged              │
│  Sort: Newest | Oldest | Severity        │
├──────────────────────────────────────────┤
│  REPORT CARD LIST                        │
│  Each card:                              │
│    Thumbnail   Status badge              │
│    Primary class  Severity chip          │
│    Location    Date                      │
│    "X objects detected"                 │
│    [View Details] [Edit] [Delete]        │
│    (Edit/Delete only if status=pending)  │
├──────────────────────────────────────────┤
│  Pagination                              │
└──────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| View report detail | Click card or [View Details] | Navigate to `/my-reports/[id]` |
| Edit report | [Edit] button (pending only) | Navigate to `/my-reports/[id]/edit` or inline edit modal |
| Delete report | [Delete] button (pending only) | Confirm dialog → `DELETE /report/my/{id}` → remove from list |
| Filter | Filter tabs | Re-fetch with status filter |
| Pagination | Page buttons | Re-fetch with page offset |

#### API Calls

```
GET /report/my?status=&page=&limit=    → Paginated own reports
DELETE /report/my/{id}                 → Delete pending report
```

---

### 23.9 Report Detail (Own) — `/my-reports/[id]`

**Access:** Reporter (own reports), Admin

#### Layout

```
Full report view:
  Media viewer (image with bounding box overlay / video player)
  Status banner: "Pending Review" / "Approved ✓" / "Rejected ✗"
  Rejection reason (if rejected)
  AI Detections section:
    Each detection: class chip + confidence bar + bounding box highlight
  Description
  Location: map inset + address
  Severity badge, Tags list
  Submitted at date
  If approved: "View on public map →" link
  Comment thread (if approved)
  If pending: [Edit Report] [Delete Report] buttons
```

#### API Calls

```
GET /report/my/{id}                    → Full report + detections
GET /reports/{id}/comments             → Comment thread (if approved)
POST /reports/{id}/comments            → Post a comment
```

---

### 23.10 Public Report Detail — `/reports/[id]`

**Access:** Public

#### Layout

Same as 23.9 but:
- No Edit/Delete buttons
- No status banner (only approved reports are public)
- Feedback form visible: per-detection thumbs-up / thumbs-down
- Hotspot zone info: "Part of [Hotspot Name] — severity: High"

#### API Calls

```
GET /reports/{id}                      → Full approved report + detections
GET /reports/{id}/comments             → Comment thread
POST /feedback                         → Submit detection feedback
POST /reports/{id}/comments            → Post comment (auth required)
DELETE /comments/{id}                  → Delete own comment (auth required)
```

---

### 23.11 Reports List — `/reports`

**Access:** Public

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR                                  │
├──────────────────────────────────────────┤
│  Heading: "Waste Reports"                │
│  Search bar (location / description)     │
│  Filter: Class | Severity | Date range  │
│  Sort: Newest | Most severe | Most waste │
├──────────────────────────────────────────┤
│  REPORT CARD GRID                        │
│  Each card:                              │
│    Thumbnail                             │
│    Class chip | Severity chip            │
│    Location address                      │
│    Objects count | Date                  │
├──────────────────────────────────────────┤
│  Pagination                              │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /reports?class=&severity=&from=&search=&page=
```

---

### 23.12 My Cleanup Jobs — `/cleanup/my`

**Access:** Reporter

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR                                  │
├──────────────────────────────────────────┤
│  Heading: "My Cleanup Assignments"       │
│  Stats: Pending | In Progress | Completed│
├──────────────────────────────────────────┤
│  Tab: Active | Completed                 │
├──────────────────────────────────────────┤
│  CLEANUP JOB CARDS                       │
│  Each card:                              │
│    Hotspot location + address            │
│    Priority chip (Low/Med/High/Critical) │
│    Status badge                          │
│    Admin notes                           │
│    Estimated waste (kg)                  │
│    Due date (if set)                     │
│    [Accept Job] button (if pending)      │
│    [Mark Complete] button (if accepted)  │
│      → opens: photo upload + actual      │
│               waste kg input             │
└──────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Accept job | [Accept Job] | `PUT /cleanup/{id}/accept` → status → in_progress |
| Mark complete | [Mark Complete] | Opens modal: optional photo upload + actual_waste input → `PUT /cleanup/{id}/complete` |

#### API Calls

```
GET /cleanup/my                        → Own assigned cleanup jobs
PUT /cleanup/{id}/accept               → Accept assignment
PUT /cleanup/{id}/complete  {          → Mark complete
  actual_waste, completion_photo
}
```

---

### 23.13 Hotspot List — `/hotspots`

**Access:** Public

#### Layout

```
┌──────────────────────────────────────────┐
│  NAVBAR                                  │
├──────────────────────────────────────────┤
│  Heading: "Pollution Hotspots"           │
│  Sort: Severity | Report Count | Newest  │
│  Filter: Active | All (admin only)       │
├──────────────────────────────────────────┤
│  HOTSPOT LIST                            │
│  Each row:                               │
│    Color-coded severity dot              │
│    Location address                      │
│    Severity score badge                  │
│    Report count | Waste count            │
│    Dominant class chip                   │
│    Cleanup status badge                  │
│    [View Details →]                      │
├──────────────────────────────────────────┤
│  Pagination                              │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /hotspots?sort=&page=
```

---

### 23.14 Hotspot Detail — `/hotspots/[id]`

**Access:** Public

#### Layout

```
Hotspot detail card:
  Severity score (large) + color badge
  Location address
  Map showing hotspot circle + all contributing pins
  Stats: total reports, total waste objects, date range
  Dominant class, radius
  Linked cleanup request status (if any)
  Contributing Reports table:
    Reporter name (anonymous if desired) | Date | Severity | Objects
    Click row → /reports/[id]
  [View on main map →] link
```

#### API Calls

```
GET /hotspots/{id}                     → Hotspot detail + linked reports
```

---

### 23.15 Public Cleanup Tracker — `/cleanup`

**Access:** Public

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "Cleanup Operations"           │
│  Stats: Pending | In Progress | Completed│
│  Filter: Status | Priority               │
├──────────────────────────────────────────┤
│  CLEANUP CARDS                           │
│  Each card:                              │
│    Hotspot location                      │
│    Priority chip                         │
│    Status badge                          │
│    Estimated waste                       │
│    Linked hotspot severity               │
│    Assigned (shows "Field team" not name)│
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /cleanup?status=&priority=
```

---

### 23.16 Statistics Page — `/stats`

**Access:** Public

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "Platform Statistics"          │
├──────────────────────────────────────────┤
│  KPI Cards row:                          │
│    Total Scans | Total Objects Detected  │
│    Approval Rate | Active Hotspots       │
│    Cleanups Done | Active Reporters      │
├──────────────────────────────────────────┤
│  Charts:                                 │
│    Reports over time (line chart)        │
│    Class distribution (pie / bar chart)  │
│    Severity distribution (bar chart)     │
│    Hotspot trend (area chart)            │
│    Cleanup completion funnel             │
│    Top 5 regions by report count         │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /stats/public                      → All chart data in one response
```

---

### 23.17 Environmental Impact — `/impact`

**Access:** Public

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "Environmental Impact"         │
├──────────────────────────────────────────┤
│  LARGE COUNTER CARDS (animated count-up) │
│    Total Waste Removed: X,XXX kg         │
│    Equivalent Plastic Bottles: X,XXX     │
│    CO₂ Equivalent Saved: X.X tonnes      │
│    Cleanup Campaigns Completed: XX       │
│    Volunteers Participated: XXX          │
├──────────────────────────────────────────┤
│  CAMPAIGN IMPACT LIST                    │
│    Each completed campaign:              │
│      Name | Date | Location | kg removed │
│      Participants count                  │
├──────────────────────────────────────────┤
│  HOW WE CALCULATE section (methodology) │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /impact                            → Cumulative stats + per-campaign list
```

---

### 23.18 Cleanup Campaigns — `/campaigns`

**Access:** Public (join requires login)

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "Community Cleanup Campaigns"  │
│  Tab: Upcoming | Active | Past           │
├──────────────────────────────────────────┤
│  CAMPAIGN CARDS                          │
│  Each card:                              │
│    Campaign banner image (if set)        │
│    Name | Date | Location                │
│    Target hotspot severity               │
│    Participants count | Target waste     │
│    Status badge                          │
│    [Join Campaign] / [Leave] / [Joined ✓]│
│    [View Details →]                      │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /campaigns?status=upcoming|active|past
POST /campaigns/{id}/join
DELETE /campaigns/{id}/leave
```

---

### 23.19 Campaign Detail — `/campaigns/[id]`

**Access:** Public

#### Layout

```
Campaign header: name, date, location map, description
Target hotspot zone highlighted on map
Stats: participants, reports submitted, waste detected so far
Progress bar: current waste vs target
Participants list (avatars or anonymous count)
If active + participant: [Submit Campaign Report →] (→ /submit with campaign context)
Past campaign: Final impact stats display
```

#### API Calls

```
GET /campaigns/{id}                    → Campaign detail
GET /admin/campaigns/{id}/participants → Participants (public count only)
```

---

### 23.20 Watch Zones — `/watch-zones`

**Access:** User, Reporter, Admin (auth required)

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "My Watch Zones"               │
│  [+ Create New Watch Zone] button        │
├──────────────────────────────────────────┤
│  ZONE LIST                               │
│  Each row:                               │
│    Zone name | Area size                 │
│    Notification preference toggle        │
│    Reports inside (count)                │
│    [Edit Polygon] [Rename] [Delete]      │
├──────────────────────────────────────────┤
│  MAP CANVAS with polygon draw tool       │
│    Existing zones rendered as overlays   │
│    Draw mode: click to place vertices,   │
│    close polygon to save                 │
└──────────────────────────────────────────┘
```

#### Functions

| Action | Trigger | Behaviour |
|---|---|---|
| Create zone | Draw polygon on map | `POST /watch-zones` with GeoJSON |
| Edit zone | [Edit Polygon] | Re-enters draw mode with existing polygon loaded |
| Rename zone | [Rename] | Inline edit → `PUT /watch-zones/{id}` |
| Delete zone | [Delete] | Confirm dialog → `DELETE /watch-zones/{id}` |
| Toggle notifications | Toggle | `PUT /watch-zones/{id}` update `notify` flag |

#### API Calls

```
GET /watch-zones
POST /watch-zones    { name, polygon: GeoJSON, notify: boolean }
PUT /watch-zones/{id}
DELETE /watch-zones/{id}
```

---

### 23.21 Notifications Inbox — `/notifications`

**Access:** User, Reporter, Admin (auth required)

#### Layout

```
┌──────────────────────────────────────────┐
│  Heading: "Notifications"                │
│  [Mark all as read] button               │
├──────────────────────────────────────────┤
│  NOTIFICATION LIST                       │
│  Each row:                               │
│    Type icon (color-coded)               │
│    Title (bold if unread)                │
│    Message excerpt                       │
│    Time ago                              │
│    Unread dot (blue)                     │
│    Click → mark as read + navigate to    │
│    related entity                        │
├──────────────────────────────────────────┤
│  Empty state: "You're all caught up!"   │
│  Pagination / infinite scroll            │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /notifications?page=
PUT /notifications/{id}/read
PUT /notifications/read-all
```

---

### 23.22 Profile — `/profile`

**Access:** User, Reporter, Admin (auth required)

#### Layout

```
┌──────────────────────────────────────────┐
│  AVATAR upload + display name            │
│  Email (read-only)                       │
│  Role badge                              │
├──────────────────────────────────────────┤
│  STATS (Reporter only):                  │
│    Total Reports | Approved | Trust Tier │
│    Badges earned row                     │
│    Cleanups completed                    │
├──────────────────────────────────────────┤
│  SETTINGS FORM:                          │
│    Display name input                    │
│    Default map location (lat/lng picker) │
│    Notification preferences:             │
│      ☑ Hotspot alerts                   │
│      ☑ Watch zone alerts                │
│      ☑ Report status updates            │
│    [Save Changes] button                 │
├──────────────────────────────────────────┤
│  PASSWORD CHANGE SECTION:               │
│    Current password                      │
│    New password + confirm               │
│    [Update Password] button              │
├──────────────────────────────────────────┤
│  DANGER ZONE:                            │
│    [Delete Account] (confirm dialog)    │
└──────────────────────────────────────────┘
```

#### API Calls

```
GET /auth/me                           → Load current user profile
PUT /profile  { display_name, default_lat, default_lng, notify_hotspots }
PUT /auth/password  { current, new }
DELETE /auth/account                   → Delete own account
GET /reporter/me/trust                 → Trust tier (Reporter only)
GET /reporter/me/badges                → Earned badges (Reporter only)
```

---

### 23.23 Model Version History — `/models`

**Access:** Public

#### Layout

```
Heading: "AI Model Versions"
Active model highlighted card (mAP50, mAP50-95, classes, date, architecture)
Version history table:
  Version name | Architecture | mAP50 | mAP50-95 | Training epochs | Date | Status
  Active row highlighted in green
```

#### API Calls

```
GET /models/public                     → All registered model versions
```

---

### 23.24 Admin Dashboard — `/admin`

**Access:** Admin only

#### Layout

```
┌──────────────────────────────────────────────────────────┐
│  NAVBAR (admin theme — dark sidebar option)              │
├──────────────────────────────────────────────────────────┤
│  KPI CARDS ROW                                           │
│    Pending Reports | Active Hotspots                     │
│    Open Cleanups | Registered Users                      │
│    Unreviewed Feedback | Active Model Version            │
├──────────────────────────────────────────────────────────┤
│  ALERTS PANEL (auto-surfaced)                            │
│    • 5 reports pending review for > 24 h                │
│    • Hotspot "River Road" severity > 60 — no cleanup    │
│    • 3 duplicate reports flagged                        │
├──────────────────────────────────────────────────────────┤
│  RECENT ACTIVITY FEED                                    │
│    Last 10 events (report submitted, user joined, etc.) │
├──────────────────────────────────────────────────────────┤
│  QUICK ACTIONS                                           │
│    [Review Pending Reports] [Create Cleanup Request]    │
│    [Activate Model Version] [Broadcast Notification]    │
├──────────────────────────────────────────────────────────┤
│  MINI CHARTS (preview — full charts at /admin/analytics) │
│    Reports this week | Hotspot severity trend           │
└──────────────────────────────────────────────────────────┘
```

#### API Calls

```
GET /admin/stats                       → All KPI counts
GET /admin/reports?status=pending&limit=5
GET /admin/hotspots?limit=5
GET /admin/logs?limit=10
```

---

### 23.25 Admin Report Review Queue — `/admin/reports`

**Access:** Admin

#### Layout

```
Heading: "Report Review Queue"
Filter tabs: All | Pending | Approved | Rejected | Flagged
Sort: Newest | Oldest | Severity
Search: by reporter name or location

REPORT TABLE:
  Thumbnail | Reporter | Location | Class | Severity | Status | Date | Actions

Actions per row:
  [Approve] [Reject] [Flag] [View Full] [Delete]

Reject flow:
  Modal: "Rejection reason" textarea → [Confirm Reject]

Bulk actions (checkbox select):
  [Approve Selected] [Reject Selected]
```

#### API Calls

```
GET /admin/reports?status=&page=
PUT /admin/reports/{id}/approve
PUT /admin/reports/{id}/reject    { reason }
PUT /admin/reports/{id}/flag
DELETE /admin/reports/{id}
```

---

### 23.26 Admin User Management — `/admin/users`

**Access:** Admin

#### Layout

```
Heading: "User Management"
Search: by name or email
Filter: Role | Suspended | Join date range

USER TABLE:
  Avatar | Name | Email | Role | Join date | Reports | Status | Actions

Actions per row:
  [Change Role ▾] [Suspend / Unsuspend] [View Reports] [Delete]

Change role modal:
  Select: user | reporter | admin → [Save]

Delete modal:
  "This will permanently delete the account and all their data."
  [Cancel] [Delete Permanently]
```

#### API Calls

```
GET /admin/users?role=&suspended=&page=
PUT /admin/users/{id}/role      { role }
PUT /admin/users/{id}/suspend   { suspended: bool }
DELETE /admin/users/{id}
GET /admin/users/{id}           → Single user detail view
```

---

### 23.27 Admin Hotspot Management — `/admin/hotspots`

**Access:** Admin

#### Layout

```
Heading: "Pollution Hotspots"
Filter: Active | Dismissed | All
Sort: Severity | Report Count | Date

HOTSPOT TABLE:
  Location | Severity Score | Reports | Waste Count | Dominant Class | Cleanup Status | Actions

Actions:
  [View Reports] [Create Cleanup Request] [Recalculate] [Dismiss]

Map view toggle: show all hotspot zones on map
```

#### API Calls

```
GET /admin/hotspots?active=&page=
POST /admin/hotspots/{id}/recalculate
DELETE /admin/hotspots/{id}           → Dismiss
POST /admin/cleanup                   → Create cleanup from this hotspot
```

---

### 23.28 Admin Cleanup Assignment Board — `/admin/cleanup`

**Access:** Admin

#### Layout

```
Heading: "Cleanup Operations"
View toggle: [Kanban] [Table]

KANBAN VIEW:
  Columns: Pending | In Progress | Completed | Cancelled
  Each card: Location | Priority | Assignee | Estimated waste | Due date
  [Assign] [Set Priority] [Cancel]

TABLE VIEW:
  All columns sortable + filter by status/priority

Assign modal:
  Dropdown: select Reporter → [Assign]

Create Cleanup modal:
  Hotspot selector | Priority | Estimated waste | Due date | Notes
  Reporter assignment (optional at creation)
  [Create]
```

#### API Calls

```
GET /admin/cleanup?status=&priority=
POST /admin/cleanup               { hotspot_id, priority, estimated_waste, due_at, notes }
PUT /admin/cleanup/{id}/assign    { user_id }
PUT /admin/cleanup/{id}/status    { status }
DELETE /admin/cleanup/{id}
```

---

### 23.29 Admin Feedback Review — `/admin/feedback`

**Access:** Admin

#### Layout

```
Heading: "Detection Feedback"
Filter: Unreviewed | Flagged for Retraining | All
Stats: Total feedback | Accuracy rate | Flagged for retraining

FEEDBACK TABLE:
  Report thumbnail | Original class | User said | Suggested class | Date | Actions

Actions:
  [Flag for Retraining] [Mark Reviewed] [View Report]

Bulk action: [Export CSV]
```

#### API Calls

```
GET /admin/feedback?status=&page=
PUT /admin/feedback/{id}/retrain
GET /admin/feedback/export
```

---

### 23.30 Admin Model Version Control — `/admin/models`

**Access:** Admin

#### Layout

```
Heading: "ML Model Versions"
[+ Register New Version] button

Active model card (highlighted):
  Version name | Architecture | mAP50 | mAP50-95 | Activated date

VERSION TABLE:
  Version name | Architecture | mAP50 | mAP50-95 | Classes | Date | Status | Actions

Actions per row:
  [Activate] (if not active) [Delete]

Register New Version modal:
  Version name input
  Architecture input (YOLOv8m, etc.)
  Upload .pt file (Supabase Storage)
  mAP50 input | mAP50-95 input
  Training epochs | Notes
  [Register Version]

[Reload Active Model] button (hot-reload without restart)
```

#### API Calls

```
GET /admin/models
POST /admin/models          { version_name, architecture, model_url, map50, map50_95 }
PUT /admin/models/{id}/activate
DELETE /admin/models/{id}
POST /admin/model/reload
```

---

### 23.31 Admin Analytics — `/admin/analytics`

**Access:** Admin

#### Layout

```
Heading: "Platform Analytics"
Date range picker (last 7d / 30d / 90d / custom)

CHART SECTIONS:
  1. Detections Over Time (line chart — by day)
  2. Class Distribution (pie chart)
  3. Severity Distribution (stacked bar)
  4. Hotspot Severity Trend (area chart)
  5. Cleanup Completion Rate (funnel)
  6. User Growth (cumulative line)
  7. Reporter Approval Rate (bar — top reporters)
  8. Model Confidence Distribution (histogram)
  9. Top Regions by Waste Density (geographic heatmap)
 10. Feedback Accuracy Rate Over Time (line)
```

#### API Calls

```
GET /admin/stats?from=&to=             → Full analytics payload
```

---

### 23.32 Admin Campaign Management — `/admin/campaigns`

**Access:** Admin

#### Layout

```
Heading: "Cleanup Campaigns"
[+ Create Campaign] button
Tab: Active | Upcoming | Completed | All

CAMPAIGN TABLE:
  Name | Target Hotspot | Date | Participants | Status | Actions

Actions: [Edit] [Close & Publish Stats] [View Participants] [Delete]

Create/Edit Campaign modal:
  Campaign name
  Description
  Target hotspot selector (dropdown from active hotspots)
  Date picker
  Area polygon draw (optional — defaults to hotspot radius)
  Target waste goal (kg)
  [Save]
```

#### API Calls

```
GET /admin/campaigns
POST /admin/campaigns
PUT /admin/campaigns/{id}
PUT /admin/campaigns/{id}/close
GET /admin/campaigns/{id}/participants
```

---

### 23.33 Admin Duplicate Review — `/admin/duplicates`

**Access:** Admin

#### Layout

```
Heading: "Duplicate Reports"
Stats: Total flagged | Confirmed duplicates | Merged

DUPLICATE PAIRS TABLE:
  Original report (thumbnail, location, date)
  Suspected duplicate (thumbnail, location, date)
  Distance apart | Similarity reason
  Actions: [Confirm Merge] [Dismiss — Not Duplicate]

Merge confirmation:
  "The duplicate report will be hidden from the map. The original remains."
  [Confirm Merge]
```

#### API Calls

```
GET /admin/duplicates
PUT /admin/duplicates/{id}/merge
PUT /admin/duplicates/{id}/dismiss
```

---

### 23.34 Admin Impact Dashboard — `/admin/impact`

**Access:** Admin

#### Layout

```
Full environmental impact breakdown:
  Same as public /impact page PLUS:
  Per-reporter contribution table
  Per-region waste removal stats
  Impact log table (raw cleanup entries with kg, date, reporter)
  [Export CSV] button
```

#### API Calls

```
GET /admin/impact                      → Full detailed impact breakdown
```

---

### 23.35 Admin API Log Viewer — `/admin/logs`

**Access:** Admin

#### Layout

```
Heading: "API Request Logs"
Filter: Route | Status code | Date range | User
Search: by route path

LOG TABLE:
  Timestamp | Method | Route | Status | Latency (ms) | User ID | IP

Click row → expanded detail panel:
  Request headers, query params, response size, error trace (if 500)
```

#### API Calls

```
GET /admin/logs?route=&status=&from=&to=&page=
```

---

## 24. Revised & Expanded Development Phases

The original Phase 1–7 plan covered broad strokes but left out critical implementation steps — particularly authentication, public community pages, the feedback/ML loop, and testing. This section replaces and expands the original plan into **10 phases** with explicit steps, responsible roles, and success criteria.

---

### Phase 0: Project Setup & Tooling
*Who is working:* All Engineers (setup sprint, 1–2 days)

**Step 1:** Create the Supabase project; save `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env`.

**Step 2:** Initialize the Next.js 16 frontend (`npx create-next-app@latest`) with TypeScript, Tailwind CSS, App Router, and ESLint.

**Step 3:** Initialize the FastAPI backend with the folder structure matching Section 2 (`routers/`, `services/`, `models/`, `middleware/`).

**Step 4:** Set up `run-dev.js` (or `concurrently`) to launch both servers with a single command.

**Step 5:** Configure `.gitignore` — exclude `.env`, `venv/`, `uploads/`, `*.pt` model files, `node_modules/`.

**Step 6:** Create the base `Navbar.tsx`, `layout.tsx`, and global CSS variables (color palette, fonts).

**Step 7:** Enable CORS on FastAPI (`*` in dev, locked domain in prod).

*Goal:* Both servers start. Frontend renders a blank layout. Backend returns `{"status": "ok"}` on `GET /health`. Git history is clean.

---

### Phase 1: Database & Foundation
*Who is working:* Backend Engineers, Database Admins

**Step 1:** Execute SQL for all **Core Tables**: `users`, `reports`, `detections`, `map_pins`, `analytics` (Section 5.2).

**Step 2:** Enable the **PostGIS** extension in Supabase and add `GEOGRAPHY(POINT, 4326)` columns + GIST indexes.

**Step 3:** Configure Supabase Storage buckets: `waste-media` (private) and `model-weights` (admin-only).

**Step 4:** Write and execute **Row Level Security policies** for all core tables (Section 5.6) — especially ensuring the `users` table is not publicly readable.

**Step 5:** Write DB triggers: `create_analytics_on_signup`, `create_map_pin_on_approval`.

**Step 6:** Seed one admin user directly into the `users` table (`role = 'admin'`).

*Goal:* Schema is locked. Storage buckets exist. RLS prevents unauthorized reads. Triggers fire correctly when tested in the Supabase SQL editor.

---

### Phase 2: Authentication Implementation
*Who is working:* Backend + Frontend Engineers

This phase is extracted from the original Phase 3 because auth is foundational — no other protected page can be built without it.

#### 2A — Backend Auth

**Step 1:** Build `POST /auth/signup` in `routers/auth.py`:
  - Create user in Supabase Auth
  - Insert row in `users` table with chosen role
  - Return `{ access_token, refresh_token, user }`

**Step 2:** Build `POST /auth/login`:
  - Validate email + password via Supabase Auth
  - Fetch role and suspension status from `users`
  - Return tokens; raise 403 if suspended

**Step 3:** Build `POST /auth/logout` (invalidate session via Supabase).

**Step 4:** Build `POST /auth/forgot-password` (trigger Supabase email reset).

**Step 5:** Implement `verify_jwt_token()` middleware and `require_role()` dependency (Section 11).

**Step 6:** Protect all non-public routes with `require_role()` at the router level.

**Step 7:** Apply rate limits: `5/min` on signup, `10/min` on login (`slowapi`).

#### 2B — Frontend Auth

**Step 1:** Build `/auth/login` page (Section 23.2) — form, validation, error states.

**Step 2:** Build `/auth/signup` page (Section 23.3) — form, role selector, validation.

**Step 3:** Build `/auth/forgot-password` page (Section 23.4).

**Step 4:** Create `AuthContext` (React context) that:
  - Stores `{ user, role, isLoading }` globally
  - Reads JWT from httpOnly cookie on mount
  - Provides `login()`, `logout()`, `signup()` helpers

**Step 5:** Update `Navbar.tsx`:
  - Show "Log In / Sign Up" when unauthenticated
  - Show user avatar dropdown (Profile, Logout) when authenticated
  - Show role-conditional nav links (Reporter gets Submit/My Reports; Admin gets /admin)

**Step 6:** Build `ProtectedRoute` wrapper that redirects unauthenticated users to `/auth/login` and unauthorised roles to an appropriate error page.

**Step 7:** Role-based redirect after login:
  - `admin` → `/admin`
  - `reporter` → `/submit`
  - `user` → `/map`

*Goal:* A new user can register, choose a role, log in, see role-appropriate navigation, and be blocked from routes outside their permission level. Token is stored in httpOnly cookie.

---

### Phase 3: ML Engine & FastAPI Core
*Who is working:* ML Engineers, Backend Engineers

**Step 1:** Integrate `YOLOv8m` (`best.pt`) into `services/yolo_service.py` — load on startup, expose `detect(file_path)` function.

**Step 2:** Build `POST /detect` (image upload, inference, return JSON detections with bounding boxes + confidence).

**Step 3:** Build `services/storage_service.py` — upload files to Supabase Storage `waste-media` bucket, return public URL.

**Step 4:** Build `services/geocode_service.py` — reverse-geocode lat/lng to human-readable address.

**Step 5:** Build `POST /report/submit` — save report row, detection rows, call storage service, call geocode service.

**Step 6:** Build `GET /report/my`, `GET /report/my/{id}`, `PUT /report/my/{id}`, `DELETE /report/my/{id}`.

**Step 7:** Build `GET /reports` (public approved list) and `GET /reports/{id}`.

**Step 8:** Write Pydantic schemas for all models in `models/` directory (Section 2 module map).

**Step 9:** Build `POST /detect` video support — OpenCV frame extraction pipeline.

*Goal:* Full report lifecycle works end-to-end in Postman. Upload image → detect → submit report → report saved to DB with media in Supabase Storage.

---

### Phase 4: Minimum Viable Frontend
*Who is working:* Frontend Engineers

**Step 1:** Build the **Landing Page** (`/`) fully per Section 23.1 — hero, live stats bar, quick detect widget, how-it-works strip, recent activity feed.

**Step 2:** Build the **Report Submission flow** (`/submit`) — all 4 steps per Section 23.7. Wire to `POST /detect` (Step 1 AI preview) and `POST /report/submit` (Step 4 final submit).

**Step 3:** Build **My Reports** (`/my-reports`) per Section 23.8 — list with status badges, filter, pagination.

**Step 4:** Build **Report Detail** (own) (`/my-reports/[id]`) per Section 23.9.

**Step 5:** Build the **interactive map** (`/map`) using Leaflet per Section 23.6 — pins, hotspot circles, filter bar, click-to-open side panel.

**Step 6:** Wire `GET /map/pins` and `GET /map/hotspots` to the map page.

**Step 7:** Build `MapView.tsx`, `HotspotMarker.tsx`, `ReportCard.tsx`, `DetectionBadge.tsx` components.

*Goal:* MVP loop complete — log in as Reporter, upload photo, AI detects, submit report, Admin approves, pin appears on public map.

---

### Phase 5: Automated Workflows
*Who is working:* Backend Engineers

**Step 1:** Execute SQL for **Production Tables**: `pollution_hotspots`, `cleanup_requests`, `notifications`, `model_versions`, `feedback` (Section 5.3).

**Step 2:** Implement `services/hotspot_service.py` — PostGIS 200 m radius clustering, severity score formula, `UPSERT pollution_hotspots`.

**Step 3:** Write DB trigger `recalculate_hotspot_on_report_approval` — fires after `UPDATE reports SET status='approved'`, calls hotspot service.

**Step 4:** Implement `services/notification_service.py` — `send_notification(user_id, type, title, message, entity_id)`.

**Step 5:** Wire notification events: report_approved, report_rejected, cleanup_assigned, cleanup_completed, hotspot_alert, model_updated.

**Step 6:** Build notification API endpoints: `GET /notifications`, `PUT /notifications/{id}/read`, `PUT /notifications/read-all`.

**Step 7:** Build `NotificationBell.tsx` — Supabase Realtime subscription, unread count badge, dropdown.

**Step 8:** Build cleanup request endpoints: `POST /admin/cleanup`, `PUT /admin/cleanup/{id}/assign`, `PUT /cleanup/{id}/accept`, `PUT /cleanup/{id}/complete`.

**Step 9:** Build model version endpoints: `POST /admin/models`, `PUT /admin/models/{id}/activate`, `POST /admin/model/reload`.

*Goal:* Approving a report automatically clusters it into a hotspot. Notifications arrive in real time. Cleanup jobs flow from creation → acceptance → completion.

---

### Phase 6: Admin & Operator Dashboards
*Who is working:* Full-Stack Engineers

**Step 1:** Build Admin layout — sidebar navigation, admin-only route guard.

**Step 2:** Build `/admin` Dashboard page (Section 23.24) — KPI cards, alerts panel, recent activity, quick action buttons.

**Step 3:** Build `/admin/reports` Report Review Queue (Section 23.25) — approve, reject, flag with reason modal.

**Step 4:** Build `/admin/users` User Management (Section 23.26) — role change, suspend, delete.

**Step 5:** Build `/admin/hotspots` (Section 23.27) — severity table, create cleanup, dismiss.

**Step 6:** Build `/admin/cleanup` Kanban board (Section 23.28) — assign, set priority, status columns.

**Step 7:** Build `/admin/models` Model Version Control (Section 23.30) — upload `.pt`, register, activate, hot-reload.

**Step 8:** Build `/admin/analytics` charts page (Section 23.31) using a chart library (Recharts or Chart.js).

**Step 9:** Build `/admin/logs` API log viewer (Section 23.35).

*Goal:* Admins can perform all governance tasks from the UI — no direct database access required during normal operations.

---

### Phase 7: Community & Public Information Pages
*Who is working:* Frontend Engineers

**Step 1:** Build `/reports` public report list (Section 23.11) — filter, search, pagination.

**Step 2:** Build `/reports/[id]` public report detail (Section 23.10) — media viewer, detection breakdown, feedback form, comments.

**Step 3:** Build `/hotspots` list (Section 23.13) and `/hotspots/[id]` detail (Section 23.14).

**Step 4:** Build `/cleanup` public tracker (Section 23.15).

**Step 5:** Build `/stats` statistics page (Section 23.16) with charts.

**Step 6:** Build `/impact` environmental counter page (Section 23.17) with animated count-up numbers.

**Step 7:** Build `/campaigns` browser (Section 23.18) and `/campaigns/[id]` detail (Section 23.19).

**Step 8:** Build `/models` public model version history (Section 23.23).

**Step 9:** Wire `FeedbackForm.tsx` — correct/incorrect radio, suggested class dropdown, `POST /feedback`.

**Step 10:** Build comment thread UI — `POST /reports/{id}/comments`, delete own comment.

*Goal:* The entire public-facing information surface is complete. Any visitor can explore reports, hotspots, cleanup status, campaigns, and impact without logging in.

---

### Phase 8: Advanced Capabilities
*Who is working:* Full-Stack Engineers

**Step 1:** Implement **Reporter Trust Tier System** (`services/trust_service.py`) — point awards on approval/cleanup/feedback. Tier thresholds: Bronze (0–9), Silver (10–29), Gold (30–99), Verified (100+).

**Step 2:** Implement auto-approval logic — Gold/Verified reporters bypass the pending queue.

**Step 3:** Build `/admin/trust` reporter trust overview.

**Step 4:** Implement **Duplicate Report Detection** (`services/duplicate_service.py`) — PostGIS 50 m proximity check + media hash comparison on submit.

**Step 5:** Build `/admin/duplicates` review queue (Section 23.33) and merge workflow.

**Step 6:** Implement **Watch Zones** (`services/watch_zone_service.py`) — PostGIS polygon containment, trigger notifications on new reports/hotspots inside zone.

**Step 7:** Build `/watch-zones` page (Section 23.20) with Leaflet polygon draw tool.

**Step 8:** Implement **Cleanup Campaign** lifecycle (`services/campaign_service.py`) — area check, report linking, impact aggregation on close.

**Step 9:** Build `/admin/campaigns` management (Section 23.32).

**Step 10:** Implement **Environmental Impact Log** (`services/impact_service.py`) — write to `impact_log` on cleanup completion, maintain materialized view for `/impact` page.

**Step 11:** Build `/profile` page (Section 23.22) — trust tier badge, earned badges, notification preferences, password change, account deletion.

*Goal:* Trusted reporters reduce Admin moderation load. Watch zones provide personalized environmental monitoring. Campaigns enable community coordination. Impact data proves real-world results.

---

### Phase 9: Testing & QA
*Who is working:* All Engineers

**Step 1 — Backend unit tests:**
  - `test_yolo_service.py`: detection returns correct schema on known test image
  - `test_hotspot_service.py`: clustering correctly aggregates nearby reports
  - `test_trust_service.py`: point awards, tier thresholds fire at correct values
  - `test_duplicate_service.py`: proximity flag triggers within 50 m, not at 200 m
  - `test_auth.py`: JWT middleware rejects expired/invalid tokens; suspended accounts get 403

**Step 2 — Backend integration tests:**
  - Full report submission flow (upload → detect → submit → DB row exists)
  - Admin approval → map pin created, hotspot recalculated, notification sent
  - Cleanup acceptance and completion flow — status transitions, analytics incremented

**Step 3 — API contract tests:**
  - All endpoints return correct HTTP status codes for auth failures (401/403)
  - All endpoints return correct validation errors (422) for bad inputs
  - Rate limiting returns 429 after threshold

**Step 4 — Frontend component tests (Jest + React Testing Library):**
  - `QuickDetectWidget`: shows detection result after mock `POST /detect`
  - `MapView`: renders pins and hotspot circles from mock API data
  - `FeedbackForm`: submits correct/incorrect correctly
  - `NotificationBell`: shows unread count badge, mark-all-read clears it

**Step 5 — End-to-end tests (Playwright):**
  - Reporter signup → submit report → admin approves → pin appears on map
  - User browses map → clicks pin → submits feedback
  - Admin creates cleanup → Reporter accepts → marks complete

**Step 6 — Security testing:**
  - Verify User-role accounts cannot hit Reporter/Admin endpoints
  - Verify JWT from one user cannot access another user's private data (RLS check)
  - Test file upload with non-image MIME types — verify rejection
  - Test oversized file upload — verify rejection

**Step 7 — Performance testing:**
  - `/map/pins` endpoint must respond in < 300 ms with 10,000 pins
  - `/detect` inference must complete in < 5 s on CPU
  - Hotspot recalculation must complete in < 2 s

*Goal:* All critical paths have test coverage. Security vulnerabilities are ruled out. Performance benchmarks pass.

---

### Phase 10: Feedback Loop & ML Improvement
*Who is working:* ML Engineers, Backend Engineers

**Step 1:** Build `/admin/feedback` panel fully (Section 23.29) — filter by unreviewed, flag for retraining, bulk export CSV.

**Step 2:** Implement feedback analytics — track "AI accuracy rate" (correct feedback / total feedback) over time, broken down by class.

**Step 3:** Build feedback export pipeline — `GET /admin/feedback/export` returns a CSV with: image URL, original class, user-suggested class, confidence at time of detection.

**Step 4:** Curate exported feedback into a new labelled dataset (Roboflow or manual). Retrain YOLOv8m with augmented dataset.

**Step 5:** Upload new `best.pt` to Supabase Storage `model-weights/` bucket.

**Step 6:** Register new model version via `/admin/models` — enter mAP metrics.

**Step 7:** A/B test new version by running inference on a held-out test set; compare mAP50 to previous version.

**Step 8:** Activate new version via `/admin/models/{id}/activate` → `POST /admin/model/reload`.

**Step 9:** Monitor community feedback accuracy rate on the new model over the following 2 weeks in `/admin/analytics`.

*Goal:* The AI model improves continuously based on real-world community corrections. Each new model version is tracked, compared, and deployed without downtime.

---

### Phase 11: Polish & Deployment
*Who is working:* DevOps, UX Engineers

**Step 1 — UX polish:**
  - Full responsive design audit across mobile (375 px), tablet (768 px), desktop (1440 px)
  - Loading skeletons on all data-fetching pages (no raw spinners)
  - Empty states on all list pages ("No reports yet — be the first to submit one")
  - Error boundary components with friendly error messages
  - Page transition animations
  - Map interaction animations (pin drop, hotspot pulse)
  - Dark mode support (optional)

**Step 2 — Accessibility:**
  - All interactive elements keyboard-navigable
  - ARIA labels on icon-only buttons
  - Sufficient color contrast (WCAG AA)
  - Screen reader tested on notification bell and map side panel

**Step 3 — Security hardening:**
  - Lock CORS to production domain
  - Enforce `SameSite=Strict; Secure` on JWT cookie
  - Enable `slowapi` rate limiting on all production endpoints
  - Rotate Supabase service role key
  - Enable Supabase Auth email verification

**Step 4 — Performance:**
  - `next/image` for all thumbnails (automatic WebP + lazy load)
  - Leaflet map lazy-loaded (dynamic import, no SSR)
  - Paginate all list endpoints (no unbounded queries)
  - Enable Supabase connection pooling (PgBouncer)

**Step 5 — Deployment:**
  - Deploy Next.js to **Vercel** (`vercel --prod`)
  - Deploy FastAPI to **Render** (Docker container, auto-deploy from `main`)
  - Set all environment variables in deployment dashboards
  - Configure custom domain and HTTPS certificates
  - Set up uptime monitoring (BetterUptime or similar)

**Step 6 — Post-launch monitoring:**
  - Sentry for frontend error tracking
  - FastAPI logs shipped to Supabase or a logging service
  - Weekly review of `/admin/analytics` for anomalies
  - Monthly model feedback review cycle (feed into Phase 10 loop)

*Goal:* Production system is live, monitored, secure, and ready for real field reporters.

---

### Phase Summary Table

| Phase | Name | Primary Team | Deliverable |
|---|---|---|---|
| 0 | Project Setup & Tooling | All | Both servers running; clean git |
| 1 | Database & Foundation | Backend / DB | Schema locked; RLS active; storage ready |
| 2 | Authentication | Backend + Frontend | Signup, login, role guard, auth context |
| 3 | ML Engine & FastAPI Core | ML + Backend | Detect API, report CRUD, storage upload |
| 4 | Minimum Viable Frontend | Frontend | Landing, submit flow, my-reports, map |
| 5 | Automated Workflows | Backend | Hotspots, cleanup, notifications, model versioning |
| 6 | Admin Dashboards | Full-Stack | All `/admin/*` pages |
| 7 | Community & Public Pages | Frontend | Reports, hotspots, stats, impact, campaigns |
| 8 | Advanced Capabilities | Full-Stack | Trust tiers, duplicates, watch zones, campaigns, impact log |
| 9 | Testing & QA | All | Unit, integration, E2E, security, performance |
| 10 | Feedback Loop & ML | ML + Backend | Feedback export, retrain, new model deploy cycle |
| 11 | Polish & Deployment | DevOps + UX | Production live, monitored, secure |

