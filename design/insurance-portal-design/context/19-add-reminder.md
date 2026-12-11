# 19 — Add Reminder

- **Figma:** `365:3316` (376×812)
- **Screenshot:** missing (rate limit).
- **Route:** `/reminders/new`.

## Layout

- Header: back + **Add Reminder**.
- Form 344×364 at (16, 120):
  - **Reminder Title \*** — Input Field, placeholder not exposed (layer “Text”).
  - **Remind when** — three `Pills` (158, 56, 71 wide). Labels are inside the component (timing mode).
  - **Calendar \*** — date field (calendar icon in the instances list). Error string available: “The input is invalid.”
  - **Time \*** — time field (clock icon). Same error affordance. Can support all-day (see list mock “Full day”).
- Bottom primary `Status` 344×48 (Save / Add) at y=720.

## API

`POST /api/reminders`. If Reminders notifications are enabled, the backend schedules an in-app Notification at the due date/time.
