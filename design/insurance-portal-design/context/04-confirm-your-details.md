# 04 — Confirm your details

- **Figma:** `325:3509` (376×812)
- **Screenshot:** `screens/04-confirm-your-details.png`
- **Route:** `/onboarding/confirm`.

## Purpose

Review name and email after Google Sign-In (and mobile OTP). Prefill from the Google profile when possible.

## Layout

- Status bar + back button (light gray circle, chevron left) at y=54.
- Title **“Confirm your details”** (bold) and subtitle **“Please review and confirm your personal details.”** (gray). (These strings are visible in the screenshot; in metadata the title layers are still named “Text”.)
- **Full Name \*** — rounded 48px input, value in mock: `Anand Mishra`.
- **Email ID** — rounded input with value `anand.mishra5@gmail.com` and a trailing green **Verify** action (`#38C793`).
- Bottom: full-width **SUBMIT** bar in solid `#007AFF` with white label, sitting on top of a standard iOS keyboard (letters, 123, emoji, @, return). **Do not build a custom keyboard** — use the platform keyboard; pin the Submit bar above it (`Status` instance at y=502, plus a keyboard bitmap `image 1` 376×262 at y=550 in the mock).

## Interaction

- Back → OTP or previous onboarding step.
- Verify: if the Google email is already verified, show a verified state; otherwise `POST /api/users/me/email/verify`.
- Submit: `PUT /api/users/me` then enter the app at Home.

## Components

Input Fields, Status (primary), back header, Danger Circle (hidden error affordance).
