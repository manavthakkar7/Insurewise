# 02 — Verify your Mobile Number

- **Figma:** `325:3410` (376×812, **hidden** on the canvas)
- **Screenshot:** missing. Hidden frames exported as 1×1 via `get_screenshot`. Do not treat a blank PNG as the design. Use this context + the sibling Confirm/OTP structure.
- **Route:** `/onboarding/mobile` (after Google Sign-In, if mobile is not verified).

## Purpose

Collect the agent’s Indian mobile number before OTP. Country code is **+91** with an **IN** flag and a dropdown chevron.

## Layout (from metadata)

- Header `Headers` 376×102: back chevron (circle, `Linear / Arrows / Alt Arrow Left`) + status bar. Hidden leftover “Flippr Coins / 400 / Add Proxy Player” layers — **do not implement**.
- Title/subtitle block at y=102 (layers are still named “Text” — use inferred copy such as **“Verify your Mobile Number”** and a short prompt to enter the number for an OTP).
- Field **Mobile No.** with required `*`. Input row includes:
  - Flag instance `IN` 16×16 + **+91** + `Alt Arrow Down` 20×20 (country-code prefix, 100×24).
  - Phone number field.
- `Status` CTA instance 376×48 at y=484 — primary **Continue** / **Send OTP** (label not exposed; match other screens’ 344×48 blue Status button, horizontally padded 16).
- Decorative `image 3` 376×280 at y=532 (bottom illustration/keyboard-area art). Do not ship a custom keyboard.

## Interaction

- Back → Get Started / cancel onboarding should sign out or leave the session incomplete.
- Submit → `POST /api/auth/mobile/send-otp` → screen 03 OTP.
