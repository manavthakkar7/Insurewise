# 11 — Add Agencies

- **Figma:** `459:4258` — misnamed “Notifications”. Visible title: **Add Agencies**.
- **Screenshot:** `screens/11-add-agencies.png`
- **Route:** `/profile/agencies/new`.

## Layout

- Header: back, **Add Agencies**.
- **Agency of \*** — select field, placeholder **Select Agency**, trailing chevron. Options are **carriers** from `GET /api/agencies` (Care Health, Tata AIG, …).
- **Agency Owned by \*** — text field, placeholder **Name**. This is the **person** who owns that carrier relationship in the agent’s book, not a company name.
- Hidden error affordance in metadata: “The input is invalid”.
- Bottom sticky primary **Save** (`#007AFF`, 344×48).

## API

`POST /api/agent-agencies` `{ agencyId, ownedByName }`. Then pop back to 10.
