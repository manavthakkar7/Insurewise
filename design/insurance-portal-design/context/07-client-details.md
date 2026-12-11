# 07 — Client Details

- **Figma:** `349:2640` (376×812)
- **Screenshot:** `screens/07-client-details.png`
- **Route:** `/clients/:id`.

## Layout

- Header: back, centered title **Client Details**, trailing pill **Edit**.
- Large initials avatar **CB** (~80px circle, gray wash).
- Name **Chandrakant Tadoba Bamane** centered, large semibold.
- Three action tiles (equal width, rounded 16, icon + caption):
  - **Call Client** (phone)
  - **WhatsApp** (official WhatsApp mark)
  - **Documents** (document/diploma icon)
- Card **Policies** with count **3** (header bar like the Clients month header):
  1. Care logo — **Care Supreme** — Health — Expiry on 18/03/27 — download
  2. HDFC ERGO — **Medisure Super Top Up** — Health Top-up — Expiry on 18/03/27 — download
  3. Tata AIG — **Comprehensive Motor Policy** — Motor — Expiry on 18/03/27 — download
- Footer of the card: **+ Add New Policy** (blue text button).
- No bottom tab bar on this stack screen (back to Clients/Home). Home Indicator only.

## Data rules

Each policy row **must show the issuing Agency (carrier) logo** and is backed by `policy.agencyId`. Download calls `GET /api/policies/{id}/document`.

## Interaction

- Edit → edit-client form (same as 08, prefilled).
- Call / WhatsApp use the client’s mobile.
- Documents → list of this client’s uploads / policy PDFs.
- Add New Policy → policy form bound to this client, **Agency \*** required.
