# 12 — Notifications (settings)

- **Figma:** `398:1876` “Notifications” (376×812)
- **Screenshot:** `screens/12-notifications.png`
- **Route:** `/profile/notifications`.

## Purpose

Per-agent preferences for **in-app notifications**. Renewal reminders are delivered in-app (see Notification entity in `DESIGN_SPEC.md`), not as a required email/SMS channel.

## Layout (as designed)

- Header: back, **Notifications**.
- Rows with title, caption, iOS-style toggle:
  1. **Enable All** — “Turn on all notifications.” Toggle **off** in the mock.
  2. **Reminders** — “Alerts for upcoming reminders.” Toggle **on** (`#34C658`).
  3. **Renewals** — mock caption: “Alerts for upcoming renewals of 1 week.” Toggle **off**.

## Product rule (implement this, not the stale “1 week” copy)

- **Renewal reminder lead time is a per-agent setting, default 30 days** (`renewalLeadDays`).
- Replace or extend the Renewals row so the agent can see and change that lead time (stepper, select, or inline “30 days”). Suggested caption: “Alerts for upcoming renewals (30 days)” or “Notify me this many days before a policy expires.”
- `PUT /api/users/me/settings` `{ enableAllNotifications, remindersEnabled, renewalsEnabled, renewalLeadDays }`.
- Enable All is a master switch for the two child toggles.
- Home’s “Due in 30d” bucket should follow `renewalLeadDays`.

## Related (not on this frame)

The header **bell** on Home/Clients opens an **inbox** of Notification records (`GET /api/notifications`). That inbox is not designed in Figma; style it like the reminder/client lists.
