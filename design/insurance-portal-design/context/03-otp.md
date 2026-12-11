# 03 — OTP

- **Figma:** `325:3612` (376×812, **hidden**)
- **Screenshot:** missing (same 1×1 limitation as 02).
- **Route:** `/onboarding/otp`.

## Purpose

Enter the 6-digit one-time password sent to the mobile number from screen 02.

## Layout

- Same header (back chevron, status bar). Ignore hidden Flippr leftovers.
- Title/subtitle layers named “Text”. Infer: “Enter OTP” / “Sent to +91 …”.
- Six OTP boxes (`Search bar` frames, 49×52, gap ~10, starting x=0 then 59, 118, 177, 236, 295). Sample digits in metadata: **2, 8, 9, 1** in the first four boxes; last two empty.
- Helper / resend line under the boxes (layer named “Text”, 344×16).
- `Status` CTA 376×48 at y=484 — primary Verify / Continue.
- Bottom `image 3` 376×280 at y=532.

## Interaction

- Auto-advance between boxes; submitting 6 digits calls `POST /api/auth/mobile/verify-otp`.
- Success → Confirm your details (04). Back → 02.
- Offer resend (cooldown) using the same send-otp endpoint.
