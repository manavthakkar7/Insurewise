# 20 — Reminders

- **Figma:** `400:2717` “Reminder” (376×812)
- **Screenshot:** missing (rate limit).
- **Route:** `/reminders`. Opened from Home **Self Reminders**.

## Layout

- Header: back (or title **Reminders**) via `Frame 26534`.
- List of reminder rows (76px, Client Cards–like):
  - **Call Narendra Sanghani for renewal** — Tomorrow, 7:00 PM
  - **Collect Wadhwani’s file** — 18/03/27, Full day
- FAB `Status` / **Add Circle** 48×48 at (304, 704) → Add Reminder (19).

## API

`GET /api/reminders`. These are the agent’s personal reminders, distinct from automatic **policy renewal** notifications (though a reminder can be about a renewal, as in the first sample).
