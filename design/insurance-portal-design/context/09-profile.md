# 09 — Profile

- **Figma:** `376:1917` (376×812)
- **Screenshot:** `screens/09-profile.png`
- **Route:** `/profile`. Opened from the header avatar.

## Layout

- Header: back, centered **Profile**.
- Identity card 344×68: avatar **M** (44px, `#B3E7FA`), **Manav Thakkar**, `99204 56789`, trailing chevron (edit profile / confirm-details style editor).
- Grouped list card — **Agencies**: shield icon, label, compact carrier logos (Care, Tata AIG, HDFC ERGO) + **+3**, chevron. This row is the agent’s **carrier book** (insurance companies they sell), not their own brokerage identity.
- Row **Notifications** (bell) → notification **settings** (12), including renewal lead time.
- Second grouped card:
  - **Support** (headphones) — no screen in the file; use support contact placeholders.
  - **Feedback** (letter) → 13
  - **About** (info) → 14
  - **More** (•••) — undesigned
- Bottom: outline **Log Out** pill, red label `#DF1E43`, then caption **Version 1.0.1**.

## Interaction

- Log Out → `POST /api/auth/logout` → Get Started. Google session should be cleared as well.
- Agencies → 10. Notifications → 12.
