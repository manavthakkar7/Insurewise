# Insurewise (InsureWise) — Insurance Portal Design Spec

This package is a **read-only design export** for a coding agent that will implement the app as a **React frontend** and **Spring Boot backend**. It is not the app itself.

- **Product name:** Insurewise (wordmark) / InsureWise (legal copy). Tagline on the mark: **BY JAGDISH J. THAKKAR**.
- **Figma:** [Insurance Portal](https://www.figma.com/design/Yen2dPod1ASI7ru5FFPaLz/Insurance-Portal?node-id=0-1) — file key `Yen2dPod1ASI7ru5FFPaLz`, page `0:1`.
- **Viewport:** All primary screens are **376 × 812** frames (iPhone X / 11 / 12–13 mini logical size) with an iOS status bar and Home Indicator. Implement as a **mobile-first** React app (responsive web or React Native). Do not treat this as a desktop layout.
- **App version shown in UI:** `1.0.1`.
- **Audience:** an insurance **agent / advisor** who manages **clients**, the **policies** those clients hold, **renewals**, **reminders**, and **resources** (forms/documents).

## How to use this folder

| Path | Contents |
|------|----------|
| `screens/<NN-slug>.png` | 1× PNG of each captured screen (376×812). Missing PNGs are listed under [Export gaps](#export-gaps). |
| `context/<NN-slug>.md` | Per-screen layout, copy, components, and implementation notes. |
| `assets/` | Logo, agency (carrier) marks, Google Sign-In button, avatar — cropped from screenshots only. Official SVG export did not complete. |
| `figma-page-metadata.xml` | Full page metadata (ids, names, positions, sizes, text layer names). |
| `_extracted/` | Raw per-screen layer trees parsed from metadata. |

---

## Product rules (authoritative — implement these even if a mock’s placeholder copy differs)

1. **Authentication is Google account only** (OAuth 2.0 / Google Sign-In). The Get Started screen has a single CTA: **Sign in with Google**. There is no email/password form in the design. After Google Sign-In, first-time users continue through optional mobile verification (OTP) and “Confirm your details.”
2. **Agency = insurance company / carrier**, not the agent’s own firm. Examples in the UI: Care Health, National Insurance Co. Ltd., HDFC ERGO, Bajaj Allianz, Generali Central, Tata AIG. Each **Policy links to an Agency** (the carrier that issued it). The Profile → Agencies list is the set of **carriers this agent sells**. “Agency Owned by” on Add Agencies is the **person who owns that carrier relationship** in the agent’s book (e.g. a family member / colleague name), not a company field.
3. **Renewal reminders are delivered as in-app notifications** (Notification entity + API below). They are not email/SMS in the current design (those channels may exist later; do not invent them as required).
4. **Renewal reminder lead time is a per-agent setting, default 30 days.** When a linked policy’s expiry date falls within the agent’s lead window, the backend should create an in-app notification (and the policy should appear in Home / Renewals buckets). The Notifications settings mock currently says *“Alerts for upcoming renewals of 1 week”* — treat that as stale placeholder copy. Implement a configurable **`renewalLeadDays` (default 30)** on the agent’s notification/settings record, and surface it on the Notifications settings screen (e.g. “Alerts for upcoming renewals (30 days)” or a numeric/stepper control). The Home “Due in 30d” bucket matches this default.

---

## Screen inventory

All primary app screens are 376×812 unless noted. Frame names in Figma are not always accurate (called out below).

| # | Slug | Figma name | Node ID | PNG | Role |
|---|------|------------|---------|-----|------|
| 01 | get-started | Get Started | `319:1082` | yes | Marketing splash + Google Sign-In |
| 02 | verify-mobile-number | Verify your Mobile Number | `325:3410` | **no** (frame hidden; screenshot rendered 1×1) | Post-login mobile number entry (`+91`) |
| 03 | otp | OTP | `325:3612` | **no** (frame hidden; 1×1) | 6-digit OTP entry |
| 04 | confirm-your-details | Confirm your details | `325:3509` | yes | Confirm full name + email (Verify) + Submit |
| 05 | home | Home | `453:2665` | yes | Dashboard: shortcuts, categories, upcoming renewals |
| 06 | clients | Clients | `74:172` | yes | Client list, search, month/sort/filter, add FAB |
| 07 | client-details | Client Details | `349:2640` | yes | Client profile, call/WhatsApp/docs, policies |
| 08 | add-client | Add Client | `361:2809` | yes | Upload-and-extract + client/policy form |
| 09 | profile | Profile | `376:1917` | yes | Agent profile, settings links, log out |
| 10 | agencies | Notifications *(misnamed)* | `459:3464` | yes | **Carriers the agent sells** — list + overflow + add FAB |
| 11 | add-agencies | Notifications *(misnamed)* | `459:4258` | yes | Add a carrier relationship |
| 12 | notifications | Notifications | `398:1876` | yes | In-app notification preferences (toggles + lead time) |
| 13 | feedback | Feedback | `398:2491` | no (MCP rate limit) | 5-point rating + comment + submit |
| 14 | about | About | `398:2042` | no | Links to Terms and Privacy |
| 15 | terms-and-conditions | About → Terms & Conditions | `398:2161` | no | Legal document (full copy in context file) |
| 16 | privacy-policy | About → Privacy Policy | `398:2102` | no | Legal document (full copy in context file) |
| 17 | renewals | Renewals | `195:1088` | no | Tab: searchable renewal list + status/type pills |
| 18 | resources | Renewals *(misnamed; lives in Resources section)* | `349:2821` | no | Tab: downloadable forms/documents + type pills |
| 19 | add-reminder | Add Reminder | `365:3316` | no | Create a personal reminder |
| 20 | reminders | Reminder | `400:2717` | no | Reminder list + add FAB (opened from Home “Self Reminders”) |
| 21 | month-filter-popup | Month filter | `184:1781` | no | Overlay: months + financial year (160×544) |
| 22 | sort-popup | Sort | `371:1854` | no | Overlay: sort options (171×152) |
| 23 | clients-filter-bottomsheet | Clients Filter | `184:893` | no | Bottom sheet: date range + sort + Apply (376×404) |

### Skipped / not exported as screens

- Hidden older **Home** `248:6089` — duplicate of 05-home.
- **Dump** section `85:914` (hidden) — leftover components.
- **Components** section `157:893` — documented under [Reusable components](#reusable-components), not as app screens.
- Duplicate **Clients Filter** component `330:3888` (same UI as 23).
- Hidden image/reference frames (`220:1556`, `220:1557`, `506:*` flight-ticket leftovers, `Page 1/Page 2` bitmaps, Symbol Tab, iOS pill, standalone `Co. filters` / `Frame 26531`).
- **Support** is a Profile row but has **no screen** in the file (use contact placeholders from the legal copy, or a mailto/deep link).
- **More** overflow (`View Details`, `Set Reminder`, `Share Details`, `Delete Record`) exists only as a component, not a full screen.
- A dedicated **notification inbox** screen is **not in the file**. The header bell should open an inbox (see Notification entity). Until a design exists, use a simple list that matches Client Cards / reminder-row styling, and keep Profile → Notifications as **settings**.

---

## User flows and navigation

### Information architecture

```
Auth
  Get Started → [Google Sign-In]
    → (first time / incomplete profile)
         Verify Mobile → OTP → Confirm your details
    → Home

Main tabs (bottom Nav Bar, 84px, four destinations)
  Home | Clients | Renewals | Resources

Global chrome (most tab roots)
  Title + bell (notification inbox) + avatar initial (Profile)

Profile stack
  Profile
    → Agencies (carrier list) → Add Agencies
    → Notifications (settings: toggles + renewal lead days)
    → Support (undesigned)
    → Feedback
    → About → Terms & Conditions
             → Privacy Policy
    → More (undesigned)
    → Log Out (returns to Get Started)
```

### Flow: sign in (Google OAuth 2.0)

1. User opens **Get Started**. Decorative 3×3 policy-type tiles (Health highlighted) sit above the headline *“Your insurance operations, simplified.”*
2. User taps **Sign in with Google** (black pill, Google G + label).
3. Frontend obtains a Google **ID token** (OpenID Connect). Backend verifies it, upserts the **User (agent)**, and issues an app session/JWT.
4. If the agent has not finished onboarding (no verified mobile and/or unconfirmed profile), continue to **Verify Mobile Number** → **OTP** (6 boxes; sample digits 2 8 9 1) → **Confirm your details** (Full Name *, Email ID with a green **Verify** action, **SUBMIT** sitting above the keyboard).
5. Otherwise go to **Home**.

Email on Confirm your details should be prefilled from the Google profile when available. “Verify” on email may trigger an email-OTP or mark a verified Google email as already verified (green “Verify” in the mock looks like an inline action; if the Google email is already verified, show a verified state instead of requiring a second proof).

### Flow: home dashboard

- Search: “Search client, company or policy no.” (company = **Agency / carrier**).
- Shortcuts: **Add New Clients** → Add Client; **Upload Policies** → Add Client (document extract path); **Self Reminders** → Reminders list.
- **Categories:** Health, Top Up, Motor, Fire, **See All** (horizontal). Filter Home/Clients/Renewals by policy type.
- **Upcoming Renewals** buckets: **Due Today**, **Due in 7d** (selected = solid primary blue), **Due in 30d**. Counts in the mock: 5 / 14 / 39. The 30-day bucket aligns with the default `renewalLeadDays`.
- Tapping a renewal **Client Card** opens **Client Details**. Cards show initials avatar, client name, policy-type icon + label, urgency (“1d left” in red), and carrier logo.

### Flow: clients

- Same search + header (bell, avatar).
- Filters: **Month** dropdown (opens 21 month-filter popup), **Sort By** (opens 22 sort popup), funnel icon (opens 23 bottomsheet).
- Sticky month header: “January, 2026” + result count (3).
- Rows: initials, name, “N policies • mobile”. Phone icon = `tel:`.
- Blue circular **+** FAB → Add Client.
- Row tap → Client Details.

### Flow: client details and policies

- Back, title “Client Details”, **Edit** (prefill Add Client / an edit variant).
- Large initials, full name.
- Actions: **Call Client**, **WhatsApp**, **Documents**.
- **Policies (N)** list: carrier logo, product name, policy type, “Expiry on DD/MM/YY”, download. **+ Add New Policy** (same form family as Add Client, bound to this client).
- Each policy is issued by an **Agency (carrier)**.

### Flow: add client / extract policy

- Dashed upload zone: “Upload Document & Extract Details” — OCR/parse a policy PDF/image, then autofill client + policy fields (Privacy Policy §3 explicitly allows this).
- Visible fields: **Name ***, **Mobile No. (optional)**, **Policy Type *** (pills: Fire, Home, Health, Health Top-up, Motor, Travel, Warehouse).
- Scrolls to additional fields not fully visible in the 812 crop: **Agency *** (carrier picker — required; policy must link to a carrier), plus further input pairs (likely dates / policy number — labels live inside Input Field instances and were not exposed in metadata).
- **Add More Policies** (secondary) and primary **Add**.

### Flow: renewals tab

- Same header/search + filter button.
- Horizontal **Pills** (four in the file; likely status or time buckets such as Due / Due soon / Renewed — labels are inside the Pills component).
- List of renewal Client Cards (same component as Home).

### Flow: resources tab

- Search + filter, three **Pills** (file-type filters; labels inside instances).
- Document rows: title (“Change Request Form”, “Portability Form”), “Uploaded on DD/MM/YYYY”, file-type / carrier icon. Tapping downloads or previews the resource.

### Flow: reminders

- Home **Self Reminders** or a plus on the Reminders screen.
- List rows: title + when (“Tomorrow, 7:00 PM”, “18/03/27, Full day”).
- **Add Reminder:** Title *, “Remind when” pills, Calendar *, Time *. Bottom primary save/submit (Status component).
- Reminder due dates should also produce **in-app notifications** when the agent has Reminders notifications enabled.

### Flow: profile, agencies (carriers), notifications

- Header avatar **M** / Profile row shows **Manav Thakkar**, mobile `99204 56789`.
- **Agencies:** list of carriers with logo, carrier name, “owned by” person, overflow (•••). FAB **+** → **Add Agencies** (Agency * dropdown of carriers, Agency Owned by * name, Save).
- **Notifications:** Enable All, Reminders toggle, Renewals toggle, plus **`renewalLeadDays`** (default 30). Toggles in the mock: Reminders ON (green), Enable All / Renewals OFF.
- **Feedback:** “How happy are you with our app?” (5-point control; layer text is placeholder “Text”, likely emoji/stars), “Anything we can do better?” textarea, submit.
- **Log Out** (red outline pill) → end session → Get Started.
- Version `1.0.1` under the logout button.

---

## Design tokens

Exact Figma variables were not exported (`get_variable_defs` failed: tool required a canvas selection, then the MCP Starter plan hit its call limit). Tokens below are **sampled from screenshots + layout metadata**. Prefer CSS variables / a theme object.

### Color

| Token | Hex | Usage |
|-------|-----|--------|
| `color.bg` | `#FFFFFF` / `#FEFEFE` / `#FBFCFC` | Screen background (near-white) |
| `color.bg.subtle` | `#F6F6F7` | Alternate wash (confirm-details) |
| `color.text.primary` | `#181818` / `#1A1A1A` / `#1C1C1C` | Headings, names, body |
| `color.text.secondary` | `#5D5E5F` / `#5E6063` | Subtitles, meta, labels |
| `color.text.tertiary` | `#9D9FA3` / `#A7ABB4` | Placeholders, search, captions |
| `color.text.onPrimary` | `#FFFFFF` | Text on blue buttons / selected chips |
| `color.primary` | `#007AFF` | iOS-like brand blue: tabs, selected chips, primary buttons, links, FAB |
| `color.primary.pressed` | `#0473FA` / `#1F8BFF` | Pressed/hover blue |
| `color.accent.mint` | `#A8E8D1`, `#75DFB0`, `#32DA82` | Get Started radial glow behind tiles |
| `color.success` | `#38C793` | “Verify” link (email) |
| `color.toggle.on` | `#34C658` | iOS-green toggle on |
| `color.danger` | `#DF1E43` / `#E41D25` | Log Out label/outline; “1d left” urgency |
| `color.border` | `#E8E8E8` / `#DFE0E1` | Hairline dividers, input strokes |
| `color.chip.bg` | `#FFFFFF` | Unselected bucket/card fill |
| `color.avatar.bg` | `#B3E7FA` / light cyan | Initial avatar (letter in blue/navy) |
| `color.google.button` | `#181818` | Sign in with Google fill |
| `color.overlay.field` | light gray fill | Search field, image placeholders |

### Typography

No text styles were exported. The UI is a clean grotesque / SF Pro–like sans. For web React, use **Inter** or **SF Pro** if available; keep tight tracking on large titles.

| Token | Size / line | Weight | Where (from layer box heights) |
|-------|-------------|--------|--------------------------------|
| `font.family` | Inter, system-ui, -apple-system, sans-serif | | |
| `type.hero` | ~28–32px / ~36 | Bold (700) | Get Started headline (2 lines) |
| `type.title` | ~28px / ~34 | Bold | Screen titles: Home, Clients, … |
| `type.section` | ~20px / ~28 | Semibold/Bold | “Categories”, “Upcoming Renewals” |
| `type.body` | ~16–17px / ~22–24 | Regular / Medium | Names, button labels, form values |
| `type.subtitle` | ~14–16px / ~20 | Regular | Descriptions, “N policies • phone” |
| `type.caption` | ~12–13px / ~16 | Regular | Meta, “Expiry on…”, version |
| `type.label` | ~13–14px / ~20 | Medium | Field labels (Name*, Email ID) |
| `type.button` | ~16–17px / ~24 | Semibold | Primary/secondary buttons |
| `type.tab` | ~11–12px | Medium | Nav Bar labels |

### Spacing, radius, elevation

- **Base grid:** 4px. Common values: **8, 12, 16, 24, 32**.
- **Horizontal page padding:** 16px. Content width **344** (376 − 32).
- **Status bar / header block** `Frame 26534` / `Frame 26571`: **376×104** (status bar + 32–40px back/title or large title + trailing icons).
- **Search row:** 56px tall; field height **40**.
- **Nav Bar:** 84px + **Home Indicator** 34px (indicator often overlays; safe-area bottom ~34).
- **List row / Client Card:** 68–76px.
- **Input:** label 20 + field **48** = 72-block; 8–12px gap between fields (~96 including spacing).
- **Primary button height:** 48 (Status component) or 52 (Google Sign-In).
- **FAB:** circular, ~56–64, primary blue, bottom-right above the nav bar.

| Token | Value | Usage |
|-------|-------|--------|
| `radius.sm` | 8–10px | Small chips, small icon buttons |
| `radius.md` | 12px | Input fields, compact cards |
| `radius.lg` | 16px | Cards, action tiles, policy group |
| `radius.pill` | 999px | Search, Google button, Log Out, category circles, FAB, selected renewal buckets, pills |
| `radius.avatar` | 999px | Initials avatars (44px profile, ~36–40 list) |

Shadows are subtle or absent (flat iOS). Cards use 1px borders more than drop shadows. Get Started tiles sit on a soft **mint radial glow**.

---

## Reusable components

From the **Components** section (`157:893`) and instances across screens:

| Component | Variants / notes |
|-----------|------------------|
| **Nav Bar** | `Home` / `Clients` / `Renewals` / `Resources`. 376×84. Active item is primary blue filled icon + label; inactive is outline gray. |
| **Home Indicator** | iOS home bar. 376×34. |
| **Frame 26534 / 26571** | Page header: back (circle chevron) + centered title, or large title + bell + avatar. |
| **Search Field** | Pill, 40px, magnifier + placeholder “Search client, company or policy no.” Optional trailing **filter** 40×40 icon button. |
| **Client Cards** | `Card Type=Renewal` (name, type icon, “Nd left”, carrier logo) and `Card Type=Client` (initials, name, “N policies • phone”, call icon). 376×72. |
| **Button** (shortcut tile) | 106.67×84 or ×68. Idle / Press. Home uses three: Add New Clients, Upload Policies, Self Reminders. |
| **Status** (CTA) | 328–344×48, variants Default / Variant2 — used as **primary solid blue** (Add, Save, Submit, Apply) and **secondary** (“Add More Policies”) and **danger outline** (Log Out). Also alert-style 48px banners on some forms. |
| **Status** (policy chip) | Default / Expired / “few days left” / Renewed. Small 24px-tall tags. |
| **Alert Banners** | Renewals=Due / None / Renewed. 344×44. |
| **Pills** | Default / Variant2 / Variant3 (40 / 36 / 32 tall). Used for policy types, month/sort, renewal filters, resource types, “Remind when”. Selected = emphasized stroke or fill. |
| **Policy Type** | Health, Motor, Travel, Warehouse, Home, Fire, Top up — icon + label. |
| **Agency Logos** (36×36) | Tata, HDFC, NIC, Care, Generali, Variant6 (Bajaj in Co. Icons). |
| **Co. Icons** (20×20) | HDFC, TATA, NIC, Generali, Care, Bajaj — used on compact rows. |
| **Input Fields** | Label (+ required * in red/orange) + 48px rounded field. Optional trailing action (“Verify”), error (“The input is invalid”) + danger icon. |
| **Checkbox** | Month filter and Sort popup. |
| **Toggle** | Notifications settings; off = gray, on = `#34C658`. |
| **Avatar** | Circle, pastel fill, one-letter initial (e.g. M, CB, EU). |
| **More** sheet items | View Details, Set Reminder, Share Details, Delete Record. |
| **Clients Filter** | Bottom sheet: More Filters, Clear All, DATE (FY 25-26, FY 24-25, Custom), SORT, Apply. |

**Icon library:** Solar-style set named `Linear / …` and `Bold / …` (Users, Arrows, Like/Heart, Transport/Scooter, Nature/Flame, Building/Home/Garage, Map/Globus, Medicine/Health, Notifications/Bell, Call/Phone, Time/Calendar/Clock, Security/Shield, Messages/Letter, Info Circle, Menu Dots, Upload/Download, Filter, Add Circle). Prefer a consistent outline icon set (Solar, Lucide, or Heroicons) at 16 / 20 / 24 / 28.

**Policy type icon mapping (from the file):**

| Type | Icon |
|------|------|
| Health | Heart |
| Health Top-up / Top Up | Heart + / hearts |
| Motor | Scooter |
| Fire | Flame |
| Home / House | Home |
| Warehouse | Garage / warehouse |
| Travel | Globe |
| P.A. (Personal Accident) | Bone / injury (Get Started only; not on Add Client pills) |

**Carriers (Agencies) appearing in mocks:** Care Health (care), National Insurance Co. Ltd. (NIC), HDFC ERGO, Bajaj Allianz, Generali Central, Tata AIG.

---

## Data entities and suggested REST API

Base path suggestion: `/api`. JSON, JWT (or session cookie) issued after Google Sign-In. All agent-scoped endpoints require `Authorization`.

### Auth (Google OAuth 2.0 / Google Sign-In)

```
POST /api/auth/google
  body: { "idToken": "<Google ID token>" }
  200: { "token": "<app JWT>", "user": User, "onboardingComplete": boolean }

GET  /api/auth/me
POST /api/auth/logout
POST /api/auth/mobile/send-otp     body: { "mobile": "+91…", "countryCode": "+91" }
POST /api/auth/mobile/verify-otp   body: { "mobile": "…", "otp": "2891.." }
PUT  /api/users/me                 body: { "fullName", "email" }   // Confirm your details
POST /api/users/me/email/verify    // optional if Google email is not treated as verified
```

### User / Agent

```
User {
  id, fullName, email, emailVerified,
  mobile, mobileVerified, countryCode,
  avatarInitial,          // derived (e.g. "M")
  createdAt, updatedAt
}

AgentSettings / NotificationSettings {
  userId,
  enableAllNotifications: boolean,
  remindersEnabled: boolean,       // “Alerts for upcoming reminders”
  renewalsEnabled: boolean,        // in-app renewal reminders
  renewalLeadDays: number          // PER-AGENT, DEFAULT 30
}
```

```
GET  /api/users/me
PUT  /api/users/me
GET  /api/users/me/settings
PUT  /api/users/me/settings        // includes renewalLeadDays (default 30 if omitted)
GET  /api/app/version              // "1.0.1" as shown on Profile
```

When `enableAll` is turned on, set both reminder and renewal flags true. When either child is turned off, `enableAll` becomes false. Changing `renewalLeadDays` should re-evaluate which policies are in the lead window (and which in-app notifications to open/dismiss).

### Agency (insurance carrier — not the agent’s firm)

```
Agency {
  id, name, shortName, logoUrl,
  // catalog of carriers the platform knows (Care Health, Tata AIG, …)
}

AgentAgency {                     // a carrier this agent sells
  id, userId, agencyId,
  ownedByName,                    // “Agency Owned by”
  createdAt
}
```

```
GET    /api/agencies                 // catalog for the Add Agencies dropdown
GET    /api/agent-agencies           // list on the Agencies screen
POST   /api/agent-agencies           // { agencyId, ownedByName }
PUT    /api/agent-agencies/{id}
DELETE /api/agent-agencies/{id}
```

### Client

```
Client {
  id, userId,
  fullName, mobile,
  initials,                       // "CB"
  policyCount,                    // denormalized or computed
  createdAt, updatedAt
}
```

```
GET    /api/clients?query=&month=&year=&sort=&fy=&policyType=
GET    /api/clients/{id}
POST   /api/clients                 // Add Client (may include first policy)
PUT    /api/clients/{id}
DELETE /api/clients/{id}
```

Sort values matching the UI: `CLIENT_NAME_ASC`, `CLIENT_NAME_DESC`, `POLICY_LATEST`, `POLICY_OLDEST`. Month filter is calendar month or financial year (`FY_25_26`, `FY_24_25`, `CUSTOM`).

### Policy (always linked to an Agency / carrier)

```
Policy {
  id, clientId, agencyId,         // agencyId REQUIRED — the issuing carrier
  userId,
  productName,                    // "Care Supreme", "Medisure Super Top Up"
  policyType,                     // HEALTH, HEALTH_TOP_UP, MOTOR, FIRE, HOME, WAREHOUSE, TRAVEL, PA
  policyNumber,
  startDate, expiryDate,
  status,                         // ACTIVE, EXPIRING, EXPIRED, RENEWED
  documentUrl,                    // uploaded policy doc
  createdAt, updatedAt
}
```

```
GET    /api/clients/{clientId}/policies
POST   /api/clients/{clientId}/policies
PUT    /api/policies/{id}
DELETE /api/policies/{id}
GET    /api/policies/{id}/document          // download
POST   /api/policies/extract                // multipart file → suggested client + policy fields
GET    /api/renewals?bucket=TODAY|D7|D30|ALL&query=&policyType=&…
       // D30 (or the agent’s renewalLeadDays) = “upcoming” window
GET    /api/renewals/summary                // { dueToday, dueIn7d, dueInLeadWindow } for Home buckets
```

A policy is “upcoming for renewal” when `expiryDate` is between today and `today + user.settings.renewalLeadDays` (default 30). Home buckets: today / next 7 days / next `renewalLeadDays` days (label the third bucket from the setting, default “Due in 30d”).

### Resource (shared forms / documents)

```
Resource {
  id, title, uploadedOn, fileUrl, fileType, agencyId?
}
GET    /api/resources?query=&type=
GET    /api/resources/{id}
POST   /api/resources
DELETE /api/resources/{id}
```

Mock rows: “Change Request Form” (uploaded 14/06/2026), “Portability Form” (08/10/2025).

### Reminder (agent’s personal / “Self Reminders”)

```
Reminder {
  id, userId, clientId?, policyId?,
  title,                          // "Call Narendra Sanghani for renewal"
  remindWhen,                     // pill value (timing mode)
  date, time, allDay,
  createdAt
}
GET    /api/reminders
POST   /api/reminders
PUT    /api/reminders/{id}
DELETE /api/reminders/{id}
```

### Notification (in-app — delivery channel for renewal reminders)

```
Notification {
  id, userId,
  type,                           // RENEWAL, REMINDER, SYSTEM
  title, body,
  read: boolean,
  createdAt,
  clientId?, policyId?, reminderId?,
  deepLink?                       // e.g. /clients/{id}
}
```

```
GET    /api/notifications?unread=&type=&page=
GET    /api/notifications/unread-count      // badge the header bell
POST   /api/notifications/{id}/read
POST   /api/notifications/read-all
GET    /api/users/me/settings               // includes notification toggles + renewalLeadDays
PUT    /api/users/me/settings
```

**Server jobs (suggested):**

- Daily (or hourly) job: for each agent with `renewalsEnabled` (or `enableAll`), find policies in that agent’s book with `expiryDate` in `(today, today + renewalLeadDays]` and upsert an in-app `RENEWAL` notification if one has not already been sent for that policy + lead window.
- On reminder due date/time: if `remindersEnabled`, create a `REMINDER` notification.
- Do not send renewal notifications when `renewalsEnabled` is false.

### Feedback

```
POST /api/feedback
  body: { "rating": 1-5, "comment": "…" }
```

### Legal

Serve Terms and Privacy from the backend or as static app content. Full copy is in `context/15-terms-and-conditions.md` and `context/16-privacy-policy.md` (effective date **22/07/2026**). Contact placeholders in the copy: `support@yourdomain.com`, `privacy@yourdomain.com`.

### Search

`GET /api/search?q=` should match **clients**, **agencies (carriers)**, and **policy numbers**, as the placeholder states.

### WhatsApp / Call

These are client-side deep links (`tel:{mobile}`, `https://wa.me/{mobile}`), not REST resources. “Documents” on Client Details can list policy documents + related resources for that client.

---

## Visual implementation notes

- Primary interactive color is **`#007AFF`**, not a custom navy. Get Started is the exception (black Google button + mint glow).
- Selected renewal bucket is a **solid blue rounded rectangle** with white count + label; unselected are outlined/white with dark count.
- Header avatar is a 32–40px circle (Home/Clients) or 44px (Profile card).
- Forms use a sticky/bottom primary button; Confirm your details pins **SUBMIT** to the top of the iOS keyboard (system keyboard is part of the mock — do not implement a custom keyboard).
- Add Client and similar screens **scroll** under a fixed header and a bottom CTA stack.
- Required fields show a red/coral asterisk after the label.
- Dividers are light and inset (not full-bleed) on grouped lists (Profile, policies, agencies).

---

## Sample data observed in the mocks

Use as fixture/seed data, not as production defaults.

- Agent: **Manav Thakkar**, mobile **99204 56789**, initial **M**.
- Clients: Chandrakant Tadoba Bamane (CB), Eknath Ulvekar (EU), Narendra Sanghani (NS), Shubh Asha (SA), Aniket Chavan (AC).
- Policies on CB: Care Supreme (Health, Care, expiry 18/03/27); Medisure Super Top Up (Health Top-up, HDFC ERGO, 18/03/27); Comprehensive Motor Policy (Motor, Tata AIG, 18/03/27).
- Confirm-details draft user: Anand Mishra, anand.mishra5@gmail.com.
- Reminders: “Call Narendra Sanghani for renewal” — Tomorrow, 7:00 PM; “Collect Wadhwani’s file” — 18/03/27, Full day.
- Onboarding month header: January, 2026.

---

## Export gaps

Recorded 27 Nov 2026. Connector: `user-Figma--veefin-design-account`. Session was read-only; the Figma file was not modified.

1. **Figma MCP Starter plan tool-call limit** was hit after metadata + the first batch of screenshots. The following never ran: `get_design_context` (no Figma-generated React reference code), `download_assets` (no official SVG/PNG exports), remaining `get_screenshot` calls, and a successful `get_variable_defs`.
2. **Screenshots missing:** 02, 03 (hidden frames rendered 1×1), and 13–23 (rate limit). Context files for those screens are built from metadata (structure, text layer names, sizes). Hidden leftover layers named “Flippr Coins” / “Add Proxy Player” appear in onboarding headers — they are `hidden=true` and must **not** be implemented.
3. **02 / 03 copy:** many text layers are still named `Text`, so titles/subtitles were not in metadata. Infer standard “Verify your mobile number” / “Enter OTP” copy; confirm against Figma when access allows.
4. **Add Client, Add Reminder, Renewals, Resources pill labels** that live only inside component instances were not expanded in metadata. Use screenshots where present (08) and reasonable labels elsewhere; re-export if a later MCP session is available.
5. **Assets** in `assets/` are 1× crops from screenshots, not source vectors. Replace when `download_assets` is available.
6. No prototype connections were exported; navigation above is inferred from chrome, labels, and section grouping.

If MCP quota resets, priority follow-up is: screenshots for 02, 03, 13–23; `get_design_context` for 01, 05, 06, 07, 08, 09; `download_assets` for logo, agency marks, and Linear/Bold icons.
