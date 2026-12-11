# 01 — Get Started

- **Figma:** `319:1082` “Get Started” (376×812, visible)
- **Screenshot:** `screens/01-get-started.png`
- **Route:** `/` (unauthenticated). After logout, return here.

## Purpose

Splash / landing screen. The only sign-in method is **Google Sign-In (OAuth 2.0 / OpenID Connect)**.

## Layout (top → bottom)

- iOS status bar (9:41, signal, wifi, battery). 340×24 at y≈8.
- **Logo** “Insurewise BY JAGDISH J. THAKKAR” with a teal/green asterisk-style mark. Image layer `Group 24 1` 158×32 at (109, 60). Cropped reference: `assets/logo-insurewise.png`.
- Decorative **3×3 policy-type tile grid** in a 376×376 stage (y=100) with a soft **mint radial gradient** behind the center. Tiles are ~120×92 cards with 28px icons + labels.
  - Center column (in focus, stronger contrast): **Fire**, **Health** (blue heart, emphasized), **Motor**.
  - Side columns (faded): House, Top Up, P.A., Warehouse, P.A., Travel.
- Copy block 328×128 at (24, 500):
  - **Headline:** “Your insurance operations, simplified.” — large bold, almost-black, 2 lines.
  - **Subhead:** “A simple way to manage clients, policies, renewals, and essential resources.” — regular, gray, 2 lines.
- **Sign in with Google** — black pill 328×52 at (24, 728). Google “G” 20×20 + label “Sign in with Google” (white/near-white). Reference crop: `assets/button-google-signin.png`.

## Colors / type

- Background `#FBFCFC`. Headline `#181818`. Subhead ~`#5E5E5E`/`#A0A0A0`.
- Mint glow `#A8E8D1`–`#75DFB0`. Health icon blue `#007AFF` / `#1886FE`.
- Button fill `#181818`, fully rounded (radius pill).

## Interaction

- Tapping **Sign in with Google** starts Google OAuth / GIS One Tap / sign-in button, sends the **ID token** to `POST /api/auth/google`, then routes to onboarding (02–04) or Home (05) depending on `onboardingComplete`.

## Components / assets

- Social icon (Google), Bold policy-type icons (Heart, Flame, Home, Health, Garage, Bone, Scooter, Globus), status bar symbols.
