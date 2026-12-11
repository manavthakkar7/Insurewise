# 05 — Home

- **Figma:** `453:2665` “Home” (376×812). Older hidden duplicate `248:6089` was skipped.
- **Screenshot:** `screens/05-home.png`
- **Route:** `/home` (default tab).

## Purpose

Agent dashboard after sign-in.

## Layout

- Status bar. Header (`Frame 26571` 376×104): large title **Home** at left; trailing **bell** (circle, notification inbox) and **avatar** “M” (light-blue circle).
- Search pill 344×40: magnifier + “Search client, company or policy no.” (“company” = **Agency / carrier**).
- Three shortcut tiles 106.67×84, 16px inset, 12px gaps:
  - **Add New Clients** (user-plus)
  - **Upload Policies** (upload)
  - **Self Reminders** (calendar/bell-person)
- Section **Categories** (20px bold) + horizontal items 60×80: Health, Top Up, Motor, Fire, **See All** (chevron circle).
- Section **Upcoming Renewals** + three buckets 106.67×68:
  - **5** Due Today (outlined)
  - **14** Due in 7d (**selected**, solid `#007AFF`, white text)
  - **39** Due in 30d (outlined)
  - The third bucket is the agent’s lead window. **Default lead time is 30 days** (`renewalLeadDays`, per-agent setting). If the agent changes the lead time, relabel this bucket (e.g. “Due in 15d”).
- List of **Client Cards** (renewal variant), 72px each:
  - **AC** Aniket Chavan — Home — **1d left** (red) — HDFC ERGO logo
  - **CB** Chandrakant Tadoba Bamane — Health — 1d left — Care logo
  - **EU** Eknath Ulvekar — (logo Tata AIG visible; row clipped)
- **Nav Bar** 376×84 at y=728: Home (active, blue house), Clients, Renewals, Resources. Home Indicator at y=778.

## Interaction

- Bell → in-app notification inbox (`GET /api/notifications`). Badge with unread count.
- Avatar → Profile (09).
- Shortcuts → Add Client (08), Add Client with upload focus, Reminders (20).
- Category → filtered lists. See All → full category/policy-type set (include Warehouse, Travel, P.A.).
- Bucket chips filter the list (today / 7d / lead window). Data: `GET /api/renewals/summary` and `GET /api/renewals?bucket=`.
- Card → Client Details (07).
- Tabs → 06, 17, 18.

## Components

Nav Bar (Home), Frame 26571 header, Search Field, shortcut Buttons (`Frame 26531/32/30`), Button buckets, Client Cards (Renewal), Policy Type icons, Agency logos, Home Indicator.
