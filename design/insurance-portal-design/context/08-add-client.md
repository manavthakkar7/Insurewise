# 08 — Add Client

- **Figma:** `361:2809` (376×812)
- **Screenshot:** `screens/08-add-client.png` (fold; the form is taller than the viewport and scrolls under a bottom CTA)
- **Route:** `/clients/new` (also reused for “Upload Policies” and “Add New Policy”).

## Layout

- Header: back, centered **Add Client**.
- Dashed rounded **upload zone** 344×128:
  - Blue upload icon
  - **Upload Document & Extract Details**
  - “Upload Document and it extracts policy details and automatically fills the client details”
  - `POST /api/policies/extract` (multipart). Prefill fields from the response; the agent must still confirm, especially **Agency (carrier)**.
- **Name \*** — `Anand Mishra`
- **Mobile No. (optional)** — `9920456789`
- **Policy Type \*** — wrapping pill group with icons:
  Fire, Home, Health, Health Top-up, Motor, Travel, Warehouse
- The metadata form continues below the fold (`Frame 26634` is 700px tall):
  - **Agency \*** — required carrier picker (pills or select). This is the **insurance company that issued the policy**, not the agent’s firm. Use `GET /api/agencies` / the agent’s `agent-agencies` list.
  - A row of two half-width Input Fields (164px) and another full-width Input Field — labels live inside instances (likely policy number and start/end dates). Confirm in Figma if MCP access returns.
- Bottom stack (`Frame 26633` at y=660):
  - Secondary **Add More Policies** (light/outlined Status)
  - Primary **Add** (solid `#007AFF` Status, 344×48, pill/large radius)

## Interaction

- Add More Policies appends another policy block (type + agency + identifiers) to the same client.
- Add → `POST /api/clients` (with nested policies, each with `agencyId`) then Client Details or Clients list.
