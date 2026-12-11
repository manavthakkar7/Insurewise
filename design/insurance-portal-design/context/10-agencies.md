# 10 — Agencies (carriers)

- **Figma:** `459:3464` — frame is **misnamed “Notifications”**. The visible title is **Agencies**.
- **Screenshot:** `screens/10-agencies.png`
- **Route:** `/profile/agencies`.

## Meaning

An **Agency** is an **insurance company / carrier** whose policies this agent sells to clients (Care Health, NIC, HDFC ERGO, etc.). It is **not** the agent’s own firm. Each **Policy.agencyId** points at a carrier from this catalog/book.

## Layout

- Header: back, centered **Agencies**.
- List rows (~72px): 36×36 carrier logo, **carrier name** (semibold), subtitle person with user icon (“owned by”), trailing overflow **•••**.
  - Care Health — Jagdish Thakkar
  - National Insurance Co. Ltd. — Jagdish Thakkar
  - National Insurance Co. Ltd. — Manisha Thakkar
  - National Insurance Co. Ltd. (HDFC ERGO logo in the mock’s fourth row; implement from data, not a hard-coded logo/name mismatch) — Manav Thakkar
  - Bajaj Allianz — Prashant Thakkar
  - Generali Central — Sameer Thakkar
  - Tata AIG — Parth Thakkar
- Blue **+** FAB → Add Agencies (11).
- Overflow should reuse the **More** component (edit / delete relationship).

## API

`GET/POST/PUT/DELETE /api/agent-agencies`. Logos from the Agency catalog.
