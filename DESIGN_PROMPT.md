# WasteVision AI — Full Website Design Prompt

## Project Overview

**WasteVision AI** is an environmental intelligence platform that uses YOLOv8 computer vision to detect waste in photos, map pollution hotspots across a region, and coordinate community cleanup operations. It has three user roles: **User** (public, browses map and submits photos), **Reporter** (verified field agent who submits professional reports and manages cleanups), and **Admin** (full system control). The app is built in Next.js with a FastAPI backend and Supabase database.

---

## Design Direction

Design an **ultra-luxury, world-class UI/UX** for every page of this application. Think the intersection of a high-end data intelligence product (like Palantir or Linear) with the editorial precision of an environmental NGO's flagship report. The aesthetic should feel **authoritative, premium, and mission-driven** — like NASA meets Vogue for the environment.

- **No generic AI aesthetics.** No purple gradients, no rounded blobs, no Inter font, no boring cards.
- Push the design to feel like it belongs in an award showcase.
- Every page must have a clear hierarchy, intentional motion, and memorable character.
- Consider micro-interactions, scroll reveals, animated stats, and meaningful transitions.
- Think about empty states, loading states, and error states — they should all be beautiful.
- The design system must be **fully cohesive** across all pages: consistent tokens, typography scale, spacing, and motion language.

---

## Global Design System

Define a complete design system that all pages share:

### Typography
- Choose a **distinctive, characterful display font** for headings (not Inter, not Space Grotesk, not Roboto — something unexpected and memorable)
- Pair it with a refined, highly legible body font
- Define a complete type scale: display, h1–h4, body, caption, label, mono (for IDs, coordinates, confidence scores)

### Color Palette
- Dark theme as the primary experience
- Define 5–8 semantic color tokens: background, surface, card, border, primary accent, danger, warning, success, muted text
- The accent color should feel distinctive — not the standard blue. Consider something that evokes environmental urgency (deep emerald? oxidized copper? warning amber? electric chartreuse?)
- Severity levels must have their own color language: low / medium / high / critical

### Motion & Animation
- Define a consistent easing curve and duration scale
- Page transitions: subtle but present
- Data reveals: staggered fade-up on scroll
- Interactive states: hover, active, focus all have distinct feels
- Loading states: elegant, not generic spinners

### Layout
- Navbar height, max content width, section padding, card border radius — all defined
- Responsive breakpoints: mobile-first but optimized for desktop dashboard use

### Components (used across all pages)
- **Navbar**: App logo + nav links + notification bell + user avatar/menu. Glassmorphism or solid — your call, but make it feel premium. Role-aware: shows different links for user/reporter/admin.
- **Footer**: Minimal, links to About + GitHub, copyright
- **Notification Bell**: Badge counter, opens an inbox drawer/popover showing recent notifications
- **Buttons**: Primary, secondary/ghost, danger — all states
- **Badges**: Role badge (user/reporter/admin), severity badge (low/medium/high/critical), status badge (pending/approved/rejected/cleanup_assigned/cleanup_done)
- **Cards**: With hover lift, border glow, and optional featured/highlighted state
- **Data table**: Sortable columns, row hover, inline action buttons
- **Empty state**: Illustration or icon + headline + CTA
- **Loading skeleton**: Shimmer effect matching the card/row it replaces
- **Toast/notification**: Success, error, warning, info variants
- **Step indicator**: 3-step progress bar used in upload flows
- **Modal/dialog**: Confirmation dialogs, detail drawers
- **GPS status banner**: Locked / acquiring / denied states

---

## Pages

---

### 1. Landing Page `/` (public, unauthenticated)

**Purpose**: Convert visitors into sign-ups. Communicate mission, capabilities, and trust.

**Layout & Content:**

**Section 1 — Full-viewport Hero**
- Takes up 100vh
- Large, bold headline: "Detect Waste. Map the Crisis. Drive Cleanup." or similar impactful statement
- Sub-headline explaining the AI-powered platform in 1–2 sentences
- Two CTAs: "Get Started Free" (primary) and "Sign In" (ghost)
- Trust line: "Free to use · Open source · Powered by YOLOv8"
- Decorative background — atmospheric, related to environment or data visualization (not stock photo)
- Vertical side labels or ornamental elements for luxury feel
- Scroll indicator at the bottom

**Section 2 — Three Feature Cards (dark surface)**
- "AI Detection" — Upload photo → instant waste classification
- "Community Map" — Live geotagged waste map
- "Field Reporting" — Become a verified reporter
- Each card: icon, label tag, title, description, CTA link
- Grid layout, cards with hover interaction

**Section 3 — How It Works (3 steps)**
- Step 01: Upload a Photo
- Step 02: AI Analyzes It (YOLOv8m, confidence scores, bounding boxes)
- Step 03: Report & Track (GPS pin, admin review, map appearance)
- Connected layout with step numbers, connector lines between steps

**Section 4 — Quote/Testimonial**
- Single powerful quote from a field reporter
- Ornamental dividers, attribution

**Section 5 — Final CTA**
- "Ready to Make an Impact?" headline
- Sign-up button
- "Already have an account? Sign in" link

**Section 6 — Logged-in Dashboard Quick View** (shown instead of full landing when user is authenticated)
- Compact welcome: "Welcome back, [Name]"
- Quick action buttons: Open Detection Tool, View Live Map, Submit Report

---

### 2. Login Page `/auth/login`

**Purpose**: Authenticate returning users.

**Layout:**
- Centered card on a rich atmospheric background (not plain)
- App logo/wordmark at top
- "Welcome back" headline
- Email input + Password input
- "Forgot password?" link
- Primary "Sign In" button
- Divider "— or —"
- "Continue with Google" button (with Google icon)
- "Don't have an account? Sign up" link at bottom
- Error states: red inline validation, shake animation on wrong password

---

### 3. Signup Page `/auth/signup`

**Purpose**: Onboard new users. Two tracks: regular user or reporter applicant.

**Layout:**
- Same atmospheric background as login
- "Create your account" headline
- Full Name, Email, Password, Confirm Password fields
- Role selector: **"I'm a regular user"** vs **"I want to be a Reporter"** (toggle or card selector — make this visually distinct and informative)
- Reporter applicants see additional note: "Reporter accounts require admin verification before full access"
- Primary "Create Account" button
- "Continue with Google" button
- "Already have an account? Sign in" link
- Password strength indicator
- Terms of service acknowledgment checkbox

---

### 4. Forgot Password `/auth/forgot-password`

**Layout:**
- Minimal centered card
- "Reset your password" headline
- Email input
- "Send Reset Link" button
- Back to login link
- Success state: confirmation message with checkmark animation

---

### 5. Complete Profile `/complete-profile`

**Purpose**: After Google OAuth signup, user needs to set their display name and choose a role.

**Layout:**
- Centered card, progress indicator at top (1 of 1 step)
- "Almost there — complete your profile" headline
- Full Name input (pre-filled from Google if available)
- Role selector (same as signup)
- "Finish Setup" button

---

### 6. Pending Verification `/pending-verification`

**Purpose**: Reporter who signed up but hasn't been verified by admin yet.

**Layout:**
- Centered, calm holding page
- Clock or hourglass illustration
- "Your reporter account is under review" headline
- "Our admins typically verify new reporters within 24–48 hours" body
- What they can do in the meantime: browse map, use detection
- Logout button

---

### 7. Suspended `/suspended`

**Layout:**
- Centered warning page
- Clear "Account Suspended" headline
- Reason if available
- Contact/appeal instructions
- Logout button

---

### 8. Verification Revoked `/verification-revoked`

**Layout:**
- Similar to suspended — reporter verification was removed by admin
- "Your reporter access has been revoked" headline
- Explanation and appeal pathway

---

### 9. AI Detect Page `/detect`

**Purpose**: Core product feature. User uploads a photo, AI detects waste objects, user reviews results and optionally submits as a report.

**Layout:**
- Page hero: "AI Waste Detection" headline with badge "Powered by YOLOv8m · 3-class detection" and sub-description
- GPS status banner below hero (3 states: acquiring / locked with coordinates / denied)
- 3-step progress bar: Upload Photo → Review & Rate → Submitted

**Step 1 — Upload:**
Two-column layout on desktop:
- LEFT: Large drag-and-drop zone. When empty: camera icon, "Drop your photo here", "or click to browse", accepted formats (JPG PNG WEBP), max size note. When file selected: image preview with filename, Change button. During detection: scan-line animation overlay with corner brackets on the image, animated loading bar.
- RIGHT: "Awaiting Detection" empty state showing the 3 detectable classes (General Waste, Plastic Bag, Plastic Bottle) as colored chips. Shows AI spinner state while detecting.
- Below left col: "Run AI Detection →" primary button + "Clear" ghost button

**Step 2 — Review:**
- LEFT: Image preview remains
- RIGHT top: Detection results card — object count, class breakdown pills (color-coded per class), confidence bars for each detection with class label
- RIGHT bottom: Review form — Star rating (1–5) for detection quality (required), Severity selector (Low/Medium/High/Critical as clickable buttons), Description textarea, AI Feedback textarea (optional)
- Action row: "Start Over" ghost + "Submit for Review →" primary

**Step 3 — Done:**
- Centered success state: large checkmark animation, "Report Submitted", description of pending admin review, GPS note, Report ID display, "Submit Another" + "View My Reports" buttons

---

### 10. Map Page `/map`

**Purpose**: Interactive live map showing all approved waste reports as pins.

**Layout:**
- Nearly full-viewport map (leaflet)
- Floating header above map: "Pollution Hotspot Map" title
- Map fills remaining height
- Map pins are color-coded by severity (low=green, medium=amber, high=orange, critical=red)
- Clicking a pin shows a popup with: thumbnail, waste type, severity, date, address
- Loading state: elegant spinner before tiles load

---

### 11. Submit Report Page `/submit` (reporter + admin only)

**Purpose**: Reporter's version of the detect+submit flow. Simpler card layout.

**Layout:**
- Centered card (narrower than detect page)
- Card header: "Submit Field Report" + step counter ("Step 1 of 3 — Upload image")
- Progress bar across top of card
- Same 3-step flow as detect: Upload → Review → Done
- More compact, form-focused aesthetic

---

### 12. Hotspots Page `/hotspots`

**Purpose**: Shows clustered waste hotspots — areas with multiple reports. Summary statistics + filterable grid of hotspot cards.

**Layout:**
- Page header: "Waste Hotspots" headline
- Summary bar: 4 stat chips — Total Reports, Critical Hotspots, High Severity, plus class breakdown
- Filter row: "All / Critical / High / Medium / Low" severity filter tabs
- Grid of hotspot cards. Each card shows:
  - Thumbnail image (or placeholder)
  - Severity badge
  - Address / city / state
  - Report count + total waste objects detected
  - Dominant waste class
  - Latest report date
  - Class breakdown mini-bar
  - "View Details →" CTA
- Loading skeleton grid
- Empty state if no hotspots match filter

---

### 13. Hotspot Detail Page `/hotspots/[id]`

**Purpose**: Deep dive into a single hotspot cluster.

**Layout:**
- Back button to hotspots list
- Large header: address/location as title, severity badge
- Two-column layout:
  - LEFT: Mini-map showing the hotspot pin, stats panel (report count, objects, dominant class, latest activity)
  - RIGHT: List of reports in this hotspot, each showing thumbnail, date, severity, detection summary
- Class breakdown chart (bar or donut)
- Cleanup status if a cleanup task exists for this hotspot

---

### 14. History Page `/history`

**Purpose**: Browse all approved reports submitted by the community.

**Layout:**
- "Community Reports" headline
- Filter/sort row: filter by waste type, severity, date range
- Feed of report cards (not the user's own — all approved reports)
- Each card: thumbnail, location, waste type badge, severity, date, total objects, submitted by (anonymized or username)
- Pagination or infinite scroll

---

### 15. My Reports Page `/my-reports` (user)

**Purpose**: User's personal report history.

**Layout:**
- "My Reports" headline with total count badge
- Filter tabs: All / Pending / Approved / Rejected
- Grid/list of report cards. Each card:
  - Thumbnail
  - Status badge (Pending / Approved / Rejected)
  - Date submitted
  - Severity
  - Objects detected
  - Location
  - "View Details →" link
- Empty state: "You haven't submitted any reports yet. Start detecting →"

---

### 16. My Report Detail `/my-reports/[id]`

**Purpose**: Full detail view of a single report the user submitted.

**Layout:**
- Back button
- Large image display
- Status badge prominently shown
- Two columns:
  - LEFT: Full detection results (class breakdown, confidence per detection, bounding box list), user's description, severity, GPS coordinates
  - RIGHT: Admin review notes (if rejected/approved with note), detection rating given, timeline of status changes
- "Submit Another" CTA at bottom

---

### 17. Reports Page `/reports` (all approved public reports)

**Purpose**: Public-facing browse of all approved waste reports.

**Layout:**
- Similar to History page — filterable grid of report cards for all approved community submissions
- Each card: thumbnail, location badge, waste class badges, severity, date
- Filter: by class, severity, date range, city

---

### 18. Report Detail `/reports/[id]`

**Purpose**: Public detail view of a single approved report.

**Layout:**
- Full image display at top
- Severity banner
- Detection breakdown: class pills with counts and confidence bars
- Location: address, GPS coordinates, mini-map
- Submission metadata: date, role of submitter
- Related hotspot link if this report belongs to a hotspot cluster

---

### 19. Profile Page `/profile`

**Purpose**: User's own profile — identity, role, stats, account settings.

**Layout:**
- Header card:
  - Large avatar (photo or initials monogram)
  - Display name + email
  - Role badge (User / Reporter / Admin)
  - Reporter verification badge if applicable (Verified / Pending)
  - Tier badge (Bronze / Silver / Gold based on activity)
- Stats row: Reports Submitted, Cleanups Completed, Detection Rating Average, Hotspots Flagged
- Account Details section: full name (editable), email (read-only), member since date
- Reporter section (if role is reporter): verification status, assigned region, cleanup stats
- Settings: Change password link, Logout button

---

### 20. Stats Page `/stats`

**Purpose**: Platform-wide statistics and analytics for all users.

**Layout:**
- "Platform Statistics" headline
- Hero stat strip: Total Reports, Active Hotspots, Cleanups Completed, Reporters Active — as large animated number counters
- Charts section:
  - Reports over time (line chart)
  - Waste class distribution (donut or bar)
  - Reports by severity distribution (bar)
  - Top cities/regions by report count
- Leaderboard: top reporters by reports submitted

---

### 21. Impact Page `/impact`

**Purpose**: Show the tangible environmental impact of the platform.

**Layout:**
- Emotional, editorial feel
- Hero: "Our Collective Impact" with animated counters: Waste Items Identified, Cleanup Tasks Completed, Hotspots Resolved, Cities Covered
- Impact stories section (cleanup campaigns with before/after stats)
- Progress toward goals (progress bars: e.g., "50 of 100 hotspots resolved this month")
- Map or heatmap showing cleanup activity by region

---

### 22. Notifications Page `/notifications`

**Purpose**: User's full notification inbox.

**Layout:**
- "Notifications" headline with unread count badge
- Filter tabs: All / Unread / Reports / Cleanups / System
- List of notification rows, each with:
  - Icon (type-specific: report approved = checkmark, cleanup assigned = clipboard, etc.)
  - Title + body text
  - Timestamp
  - Unread indicator dot
  - Mark as read / dismiss action
- "Mark all as read" button
- Empty state: "You're all caught up" with a satisfying illustration

---

### 23. Watch Zones Page `/watch-zones` and `/reporter/watch-zones`

**Purpose**: Reporter can define geographic zones to monitor. View reports and hotspots within those zones.

**Layout:**
- "Watch Zones" headline
- "Create Zone" button → opens modal with map picker and zone name input
- Grid of zone cards. Each card:
  - Zone name
  - Area/radius indicator
  - Number of reports within zone
  - Number of hotspots within zone
  - Last activity date
  - View Zone button → shows map focused on that zone with pins
- Zone detail view: mini-map + report list for that zone

---

### 24. Video Scan Page `/video-scan` and `/reporter/video-scan`

**Purpose**: Run YOLOv8 detection on video files (frame-by-frame analysis).

**Layout:**
- Page hero: "Video Scan" headline, sub-description
- Upload zone: drag-and-drop for video files (MP4, MOV, AVI)
- After upload: video preview player
- "Run Detection" button
- During processing: progress bar with frame count ("Analyzing frame 42 of 180...")
- Results: timeline of frames where detections occurred, summary of all objects found across the video
- Export/submit option

---

### 25. Models Page `/models` and `/admin/models`

**Purpose**: View information about the AI model(s) powering the platform.

**Layout:**
- Page header: "Detection Models"
- Model version card (for current active model):
  - Model name and version
  - Architecture (YOLOv8m)
  - Input resolution (768×768)
  - Number of classes (3)
  - Confidence threshold
  - Training date / dataset size
  - Precision / Recall / mAP metrics as stat bars
  - Active badge
- Admin variant: also shows "Upload New Model" button, model history list, ability to set active model

---

### 26. Cleanup / My Cleanups `/cleanup/my`

**Purpose**: User or reporter sees their assigned cleanup tasks.

**Layout:**
- "My Cleanup Tasks" headline
- Filter tabs: Active / Completed / All
- List of cleanup task cards. Each card:
  - Location / hotspot name
  - Assigned date
  - Target date
  - Status (Assigned / In Progress / Completed)
  - Severity of the hotspot
  - Preview thumbnail
  - "View Task" → detail with map, checklist, proof submission
- Completed tasks show: completion date, proof photo thumbnail, admin verification status

---

### 27. About Page `/about`

**Purpose**: Mission, technology, and team.

**Layout:**
- Hero: bold "About WasteVision" editorial header
- Mission section: impactful 2–3 sentence mission statement
- Technology section: how the AI works (YOLOv8m, 3 classes, confidence threshold, training methodology)
- How the platform works: flow diagram (Submit → Detect → Review → Map → Cleanup)
- Open source section: link to GitHub
- Team/credits section

---

## Reporter Section Pages (`/reporter/...`)

Reporter dashboard is a dedicated shell with a sidebar or top nav showing reporter-specific navigation.

### 28. Reporter Dashboard `/reporter`

**Layout:**
- Welcome banner: "Reporter Dashboard, [Name]" + verification badge
- Stats row: Reports This Month, Active Cleanups, Watch Zones, Detection Rating Average
- Quick actions: Submit Report, View Map, My Reports, Watch Zones, Cleanups
- Recent activity feed: last 5 reports and their statuses
- Cleanup tasks due soon

### 29. Reporter Map `/reporter/map`

**Purpose**: Same interactive map as `/map` but with reporter-specific overlays: their own reports highlighted, watch zone boundaries shown, hotspot clustering.

**Layout:**
- Full-viewport map
- Floating reporter toolbar: filter by own reports / all reports, toggle watch zone boundaries, toggle hotspots
- Legend panel

### 30. Reporter My Reports `/reporter/my-reports`

**Purpose**: Reporter's own submitted reports with additional detail relevant to reporters (approval status, feedback from admin, detection rating history).

**Layout:**
- Same as user `/my-reports` but with additional columns: detection rating, admin feedback/notes
- Filter: All / Pending / Approved / Rejected / Flagged

### 31. Reporter Hotspots `/reporter/hotspots`

**Purpose**: Reporter-specific view of hotspots — shows which ones they've contributed to, which have cleanup tasks assigned.

**Layout:**
- Same grid as `/hotspots` but with "My Contributions" column on each card
- Additional filter: "Hotspots I've reported" toggle

### 32. Reporter Cleanup `/reporter/cleanup`

**Purpose**: Reporter accepts and manages cleanup jobs.

**Layout:**
- Two sections:
  - **Available Cleanup Jobs**: Hotspots that need cleanup — grid of task cards with "Accept Job" button
  - **My Active Jobs**: Accepted jobs with status, proof submission button, complete job button
- Each available job card: location, severity, report count, distance (if GPS available), quick map preview

### 33. Reporter Campaigns `/reporter/campaigns`

**Purpose**: View and join organized cleanup campaigns run by admins.

**Layout:**
- "Campaigns" headline
- Filter: Active / Upcoming / Completed
- Campaign cards. Each card:
  - Campaign name + description
  - Start/end dates
  - Target area/region
  - Number of participants
  - Tasks remaining
  - Join / View button

### 34. Reporter Impact `/reporter/impact`

**Purpose**: Reporter's personal environmental impact dashboard.

**Layout:**
- "Your Impact" hero with animated personal stats: Reports Submitted, Waste Items Documented, Cleanups Completed, Hotspots Resolved
- Monthly breakdown chart
- Tier progression: current tier (Bronze/Silver/Gold) + progress to next tier
- Impact narrative: "You've helped document X kg of waste across Y locations"

### 35. Reporter Notifications `/reporter/notifications`

Same layout as user notifications but with reporter-specific notification types: new cleanup available, verification status change, campaign invitation, report approved/rejected.

---

## Admin Section Pages (`/admin/...`)

Admin dashboard has a persistent sidebar navigation. All admin pages feel like a professional operations console — data-dense, precise, action-oriented.

### 36. Admin Dashboard `/admin`

**Layout:**
- Stats row: Total Reports, Pending Review, Active Reporters, Hotspots Active, Cleanups Ongoing, Users Total — as metric cards with trend indicators (↑ vs last week)
- Two-column main area:
  - LEFT: Pending Reports queue (last 5 pending user-submitted reports with quick approve/reject buttons)
  - RIGHT: Recent Activity log (last 10 system events: user signups, report submissions, approvals, cleanups)
- Bottom: Quick links to all admin sub-pages

### 37. Admin Reports `/admin/reports`

**Purpose**: Review and moderate all submitted reports.

**Layout:**
- "Reports" headline with count badge
- Filter row: Status (All/Pending/Approved/Rejected/Flagged), Role (All/User/Reporter), Severity, Date range, Search
- Data table with columns: Thumbnail, ID, Submitted By, Role, Date, Severity, Status, Objects, Actions
- Row actions: Approve, Reject (with reason modal), Flag, View Detail
- Bulk actions: select multiple → approve all / reject all
- Report detail drawer/modal: full image, detection results, GPS coordinates, user description, admin notes input, action buttons

### 38. Admin Users `/admin/users`

**Purpose**: Manage all platform users.

**Layout:**
- "Users" headline with total count
- Filter: Role (All/User/Reporter/Admin), Status (Active/Suspended), Search by name/email
- Data table: Avatar, Name, Email, Role, Status, Joined, Reports Count, Actions
- Row actions: Edit Role, Verify Reporter, Suspend, Delete
- Edit modal: change role, change status, add admin note
- Reporter verification row: shows "Verify" button for pending reporters

### 39. Admin Analytics `/admin/analytics`

**Purpose**: Deep platform analytics for admins.

**Layout:**
- Date range picker (7d / 30d / 90d / custom)
- KPI row: New Users, Reports Submitted, Approval Rate, Avg Detection Confidence
- Charts:
  - Reports over time (area chart)
  - User growth (line chart)
  - Detection accuracy distribution (histogram)
  - Waste class distribution (donut)
  - Reports by city/region (bar chart)
  - Reporter activity ranking (table)
- All charts have export button

### 40. Admin Hotspots `/admin/hotspots`

**Purpose**: Manage hotspot clusters — assign cleanup tasks, update status, merge/split hotspots.

**Layout:**
- Same grid as user hotspots but with additional admin actions on each card:
  - Assign Cleanup Task (opens modal with reporter selector + deadline picker)
  - Mark as Resolved
  - Merge with another hotspot
- Resolved hotspots in separate "Resolved" tab
- Stats bar: Active Hotspots, Critical Count, Assigned to Cleanup, Resolved This Month

### 41. Admin Cleanup `/admin/cleanup`

**Purpose**: Manage all cleanup tasks — creation, assignment, monitoring, verification.

**Layout:**
- "Cleanup Management" headline
- Stats row: Total Tasks, Active, Completed, Overdue
- Filter tabs: All / Active / Completed / Overdue
- Data table: Task ID, Hotspot location, Assigned Reporter, Status, Created Date, Target Date, Completion Date, Proof Status
- Row actions: View details, Re-assign, Mark complete, Verify proof
- Proof verification modal: shows reporter's submitted photo, approve or request re-submission

### 42. Admin Campaigns `/admin/campaigns`

**Purpose**: Create and manage organized cleanup campaigns.

**Layout:**
- "Campaigns" headline
- "Create Campaign" button → opens creation form modal
- Cards for each campaign:
  - Campaign name, description, dates
  - Target region
  - Participant count
  - Tasks linked
  - Status badge
  - Edit / Archive buttons
- Campaign detail: full description, participant list, task list, progress bar

### 43. Admin Models `/admin/models`

**Purpose**: Manage AI model versions.

**Layout:**
- "AI Models" headline
- Active model displayed prominently: version, architecture, metrics, upload date
- Model list: version history table with precision/recall/mAP per version
- "Upload New Model" button → file upload modal with version tag, description, metric inputs
- "Set as Active" button per model version (with confirmation dialog)

### 44. Admin Impact `/admin/impact`

**Purpose**: Platform-wide impact report for admin oversight.

**Layout:**
- Same as user Impact page but with additional data: admin controls for impact period, breakdown by reporter, export PDF report button

### 45. Admin Feedback `/admin/feedback`

**Purpose**: View detection quality feedback submitted by users (star ratings + text feedback after each detection).

**Layout:**
- "Detection Feedback" headline
- Stats: Average Rating, Total Feedback Submitted, Ratings Distribution (bar chart: 1★–5★)
- Filter: Date range, Rating (1–5), Search
- Feed of feedback entries: image thumbnail, rating, feedback text, class detected, user (anonymized), date
- Export feedback as CSV button

### 46. Admin Logs `/admin/logs`

**Purpose**: Full system activity log for audit purposes.

**Layout:**
- "Activity Logs" headline
- Filter: Action type, User, Date range, Search
- Data table (dense, monospace for action codes): Timestamp, User, Role, Action, Details, IP (if available)
- Color-coded action types (approve=green, reject=red, suspend=orange, signup=cyan, etc.)
- Export as CSV/JSON button
- Auto-refresh toggle (live log tailing mode)

---

## Design Notes for Implementation

1. **Severity color language must be consistent everywhere**: Low = teal/green, Medium = amber, High = orange, Critical = red. These appear in badges, borders, backgrounds, and map pins.

2. **Detection class color language**: General Waste = amber/yellow, Plastic Bag = red/coral, Plastic Bottle = blue. These appear in pills, confidence bars, and breakdown charts.

3. **Role color language**: User = neutral/white, Reporter = teal/emerald, Admin = gold/amber.

4. **Map pins** should be custom SVG markers (not default leaflet pins) that match the severity color system.

5. **Every form** needs beautiful focus states, inline validation, and loading states on submit.

6. **Every data table** needs column sorting, loading skeletons, empty states, and row hover effects.

7. **Every page** with data fetching needs a loading skeleton that exactly matches the shape of the loaded content.

8. **Admin pages** can be denser — they are used by power users who want maximum information density. Don't force the same generous spacing as marketing pages onto dashboard tools.

9. **Reporter pages** sit between admin density and user simplicity — functional but not as data-heavy as admin.

10. **Auth pages** (login, signup) should feel atmospheric and premium — they are the first impression. A strong visual background or texture, not a plain form.

---

## Technical Constraints

- **Framework**: Next.js 16 App Router (TypeScript)
- **Styling**: Tailwind CSS v4 + CSS Modules (per-page .module.css files)
- **Map**: Leaflet 1.9.4 via react-leaflet — must use `next/dynamic` with `ssr: false`
- **Path alias**: `@/*` → `src/*`
- **API**: All calls go through `/api/...` which proxies to FastAPI backend at port 8000
- **Auth**: Supabase JWT stored in cookies, validated server-side
- **Fonts**: Load via Google Fonts in globals.css `@import`

---

*Design all of the above pages as a complete, cohesive system. Every page should feel like it belongs to the same product family while having appropriate character for its purpose. The result should be something a user would genuinely be proud to show off and use every day.*
