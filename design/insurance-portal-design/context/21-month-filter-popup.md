# 21 — Month filter popup

- **Figma:** `184:1781` “Month filter” (**160×544** overlay, not a full screen)
- **Screenshot:** missing.
- **Use:** anchored to the Clients **Month** chip (06).

## Layout

- List of months **January–December**, each with a **Checkbox** 20×20.
- Section label **FINANCIAL YEAR**.
- Checkboxes: **F.Y. 25-26**, **F.Y. 24-25**.

Single-select (month *or* a FY). Applying should filter `GET /api/clients`. Dismiss on outside tap.
