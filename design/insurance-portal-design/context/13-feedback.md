# 13 — Feedback

- **Figma:** `398:2491` (376×812)
- **Screenshot:** missing (MCP rate limit). Structure from metadata.
- **Route:** `/profile/feedback`.

## Layout

- Header `Frame 26534` 376×104: back + title **Feedback** (title lives inside the header component).
- Block 344×220 at (16, 120):
  - **How happy are you with our app?**
  - Five 60×48 hit targets in a row (placeholders named “Text” — implement as 1–5 **stars or emoji**).
  - **Anything we can do better?** + multiline Input Field 344×96.
- Bottom `Status` primary button 344×48 at y=720 (Submit).

## API

`POST /api/feedback` `{ rating: 1-5, comment }`. Then toast + pop.
