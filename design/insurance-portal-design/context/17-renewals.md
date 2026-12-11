# 17 — Renewals

- **Figma:** `195:1088` “Renewals” (376×812)
- **Screenshot:** missing (rate limit).
- **Route:** `/renewals` (tab).

## Layout (metadata)

- Header `Frame 26534` 376×104 — large title **Renewals** (component) + bell + avatar, consistent with other tabs; confirm visually when a screenshot is available.
- Search 294×40 + filter 40×40 (y=104), same placeholder as Home: “Search client, company or policy no.”
- Pill row `Frame 26586` 376×52 at y=160: four `Pills` instances (widths 92, 84, 87, 89). Labels are inside the component (likely Due Today / 7 days / lead window / Renewed, or policy types). Default lead window is **30 days**.
- List of four **Client Cards** (Renewal variant) at y=212, 72px each — same row treatment as Home upcoming renewals (name, policy type, urgency, **carrier logo**).
- Nav Bar with **Renewals** active + Home Indicator.

## API

`GET /api/renewals?bucket=&query=&policyType=`. Buckets must honor `renewalLeadDays` (default 30). Tapping a row → Client Details.
