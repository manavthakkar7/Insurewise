# 06 — Clients

- **Figma:** `74:172` “Clients” (376×812)
- **Screenshot:** `screens/06-clients.png`
- **Route:** `/clients` (tab).

## Layout

- Header: title **Clients**, bell, avatar **M** (same as Home).
- Search pill (294×40 when a filter button is present) + **filter** 40×40 funnel on the right (`Linear / Essentional, UI / Filter`) → bottomsheet 23.
- Chip row: **Month** ▾ and **Sort By** ▾ (pills with trailing chevron) → popups 21 and 22.
- Group header bar: **January, 2026** (left) and count **3** (right), light gray wash, 16px inset.
- Client rows (`Client Cards` / Client variant):
  - Circle initials (CB, EU, NS, SA)
  - Name (semibold)
  - Meta: `4 policies • 99204 56789`
  - Trailing phone icon (`Linear / Call / Phone Rounded`) → `tel:`
- Blue circular **+** FAB, lower right, above the nav bar → Add Client (08).
- Nav Bar with **Clients** active (blue).

## Sample rows

Chandrakant Tadoba Bamane, Eknath Ulvekar, Narendra Sanghani, Shubh Asha — each “4 policies • 99204 56789”.

## API

`GET /api/clients?query=&month=&year=&sort=&fy=`

Row tap → Client Details (07).
