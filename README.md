# Insurewise — insurance agent portal

A mobile-first web app for insurance agents to keep client records, track policy renewals,
store resources (forms, brochures, policy copies), manage the insurance companies (agencies)
they sell for, and get in-app renewal reminders. Built from the Figma file *Insurance Portal*.

- **frontend/** React 18 + TypeScript + Vite + React Router (port 5173)
- **backend/** Spring Boot 3.3 (Java 21, Maven): Web, Data JPA, Security (JWT), Validation, Scheduling (port 8080)
- **Database:** embedded file-based H2 at `backend/data/` (zero setup)
- **Files:** uploads are stored on disk at `backend/uploads/`
- **OCR:** PDFBox (text PDFs) + Tesseract via Tess4J (scans/photos), English model bundled in `backend/tessdata/`
- **Reports export:** Apache POI (.xlsx) and CSV
- **samples/** sample policy copies (text PDFs, a phone photo, an image-only PDF) for trying the scanner
- **e2e/** API + browser checks (Playwright)
- **design/** the exported Figma spec, screenshots and assets

## Run it

Prerequisites: Java 21, Maven 3.9+, Node.js 20+ (all on PATH).

```powershell
cd C:\Users\DELL\insurance-portal
powershell -ExecutionPolicy Bypass -File .\start.ps1      # builds if needed, starts both in the background
powershell -ExecutionPolicy Bypass -File .\stop.ps1       # stops both
powershell -ExecutionPolicy Bypass -File .\start.ps1 -Rebuild   # rebuild the backend jar first
```

Then open **http://localhost:5173**. Logs go to `logs\`.

Manual / dev mode (two terminals):

```powershell
cd backend;  mvn spring-boot:run
cd frontend; npm install; npm run dev
```

The Vite dev server proxies `/api` to `http://localhost:8080`, and the backend also allows CORS from `http://localhost:5173`.

## Logging in

### Right now: developer login
Google sign-in needs an OAuth client ID. Until one is configured, **Sign in with Google** opens a
clearly-labelled **Developer login** sheet. Press **Continue** with the default email
`manav@insurewise.local` to open the seeded demo account (Manav Thakkar). Any other email creates a
new, empty account and walks through onboarding (mobile OTP, then Confirm your details). With no SMS
provider configured, the OTP is shown on screen.

Turn it off with `DEV_LOGIN_ENABLED=false` once Google works.

### Google sign-in
1. In Google Cloud Console, go to **APIs & Services → Credentials → Create credentials → OAuth client ID** and choose **Web application**.
2. Under **Authorized JavaScript origins**, add `http://localhost:5173` (plus your production origin later). No redirect URI is needed, because the app uses Google Identity Services ID tokens.
3. Copy `local.env.example` to `local.env` and set `GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com`.
   - Optional: set `SEED_OWNER_EMAIL` to your Google email **before the first start** (or delete `backend/data/`) so Google sign-in opens the demo data.
4. Restart with `.\start.ps1`. The frontend reads the client ID from `GET /api/auth/config`, so you only set it once on the backend (or `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` as an override).

Flow: Google Identity Services gives the browser an **ID token**. `POST /api/auth/google` verifies it
(signature, audience = your client ID, expiry) with Google's library, creates or updates the agent,
and returns the app's own **JWT** (HS256, 7 days), which the frontend sends as `Authorization: Bearer …`.

## Features
| Area | What works |
|---|---|
| Get Started / onboarding | Google sign-in (when configured) + dev login, mobile number + OTP, Confirm your details |
| Home | search, shortcuts (Add client, Upload policies, Self reminders), category filter, Due Today / 7d / *lead*-day buckets with live counts, renewal cards |
| Clients | search (name, mobile, policy no., insurer), Month / F.Y. popup, Sort popup, More Filters bottom sheet (FY, custom dates, sort), grouped by month, call button, + FAB |
| Client details | call, WhatsApp, documents, policy list with insurer logos, expiry and status, download or upload policy copy, mark renewed, set reminder, edit or delete policy, add policy, edit or delete client |
| Add client | name, mobile, email, date of birth, address, multiple policies (with sum insured); *Scan a policy copy* jumps to the scanner |
| Renewals | 7d / lead-window / expired / renewed pills, policy-type filter, search |
| Resources | upload (form, brochure, policy copy, other; optional insurer), type pills, search, download, delete |
| Reminders | list, add or edit (Only once / Daily / Weekly, date, time or full day, optional client), mark done, delete |
| Notifications | bell badge, inbox, mark read or read all, deep links to the client |
| Renewal nudges | one tap on a renewal (Home, Renewals, client policy sheet, family view) opens an editable prefilled message → **WhatsApp** (`wa.me`) or **SMS** (`sms:`) from the agent's own phone; every send is logged on the policy ("Nudged 2d ago"), with a warning if nudged in the last 3 days |
| Renewal message | *Profile → Renewal message*: template with placeholder chips and live preview |
| Families | group a household (head, spouse, child, parent, sibling, …); family view with members, all policies, yearly premium, upcoming renewals; add an existing client or a new person; change relation/head; filter and search clients by family |
| Scan policy copy | *Home → Upload Policies* or *Add Client*: PDF or photo → extracted fields with confidence badges → **create a new client** or, if it matches an existing client (policy no. → mobile → name), **review a diff** and apply only the ticked changes; members covered can be added to the family; the file is saved as the policy copy. Nothing is saved without confirming |
| Reports | *Home → This month card* or *Profile → Reports*: retention, renewed / lapsed / upcoming by month, premium totals, business by insurer and category, top clients and families, lapsed list, nudges sent; presets or custom range; **Export Excel** (7 sheets) and **CSV** |
| Profile | edit profile, Agencies (add, edit, remove, including a new insurer not in the list), Notification settings, Support, Feedback (1–5 + comment), About, Terms, Privacy, Log out |

### Renewal reminders
`NotificationJob` runs at startup and every 15 minutes (`NOTIFY_CRON`). For each agent with Renewals
notifications on, it creates one in-app `RENEWAL` notification per policy whose expiry falls within
**today … today + renewalLeadDays** (default **30**, set per agent under *Profile → Notifications*).
Changing the lead time re-runs the job immediately and clears stale unread alerts. Due self
reminders create `REMINDER` notifications.

### Policy scanning (OCR)
`POST /api/ocr/extract` (multipart `file`) runs entirely on your machine, with no cloud service:
1. **Text PDFs** (what insurers email): text is read with PDFBox, so it's instant and exact.
2. **Scanned PDFs / photos** (JPG, PNG, TIFF, WebP): pages are rendered at 300 DPI, converted to greyscale, small photos are upscaled, then read by **Tesseract 5** through Tess4J.
3. The text goes through `PolicyParser`: insurer detection (10 Indian insurers with their policy-number formats and product names, plus generic rules), labelled-field rules for name, DOB, mobile, email, address, policy no., product, category, sum insured / IDV, premium (prefers *total* incl. GST), period/start/expiry, and the members table. Helplines, agent and registered-office lines are ignored. Amounts understand `15,00,000`, `15 Lakh`, `1.5 Cr`.
4. Each field has a confidence (OCR results are scored lower). The review screen shows **Looks right / Please check / Not found**, and nothing is saved until you confirm.

**Windows:** nothing to install. The Tess4J jar includes the Windows Tesseract/Leptonica DLLs, and `backend/tessdata/eng.traineddata` is in the repo. If the backend log shows a DLL load error, install the *Microsoft Visual C++ Redistributable 2015–2022 (x64)*. To use a different language model or folder, set `TESSDATA_DIR`.
**Linux/macOS:** install Tesseract (`sudo apt install tesseract-ocr` / `brew install tesseract`).
If OCR isn't available, text PDFs still work and scans show a warning.

### Renewal nudges
Default: the browser opens WhatsApp or the SMS app with the message ready, and the agent presses send. Nothing leaves the server, and the client sees the agent's own number.
Optional automatic sending (`MessagingProvider` interface): set `MESSAGING_PROVIDER=twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (for example `whatsapp:+14155238886`). A **Send automatically** button then appears. WhatsApp Business rules need an approved template for business-initiated messages. Add Gupshup, MSG91 and others by implementing `MessagingProvider`.

### Reports
Each policy term that ends inside the range is one *renewal due*. **Renewed** = logged in renewal history (Mark as renewed, or a scanned copy with a later expiry). **Lapsed** = expiry passed without a renewal. **Upcoming** = not due yet. **Retention = renewed ÷ (renewed + lapsed)**. Business by insurer and category uses in-force (not expired) policies. Renewal history starts when you upgrade to this version, so reset the database if you want the demo history.

## Configuration (env vars or `local.env`)
| Var | Default | |
|---|---|---|
| `GOOGLE_CLIENT_ID` | *(empty)* | Google OAuth Web client ID |
| `DEV_LOGIN_ENABLED` | `true` | developer login |
| `JWT_SECRET` | dev value | **change this for real use** (32+ chars) |
| `SEED_OWNER_EMAIL` | `manav@insurewise.local` | owner of the demo data |
| `SEED_ENABLED` | `true` | seed demo data on a fresh DB |
| `DB_URL` / `DB_USER` / `DB_PASSWORD` | H2 file | JDBC settings |
| `STORAGE_DIR` | `./uploads` | where uploaded files go |
| `CORS_ORIGINS` | `http://localhost:5173,…` | allowed browser origins |
| `NOTIFY_CRON` | `0 */15 * * * *` | notification job schedule |
| `TESSDATA_DIR` | `./tessdata` | Tesseract language data folder |
| `MESSAGING_PROVIDER` | `none` | `twilio` to enable automatic sending |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` | *(empty)* | Twilio credentials |

H2 console: http://localhost:8080/h2-console (JDBC URL `jdbc:h2:file:./data/insurewise;AUTO_SERVER=TRUE`, user `sa`, no password).
To reset demo data, stop the servers and delete `backend\data` and `backend\uploads`.

### Switching to PostgreSQL or MySQL
1. In `backend/pom.xml`, uncomment the `postgresql` (or `mysql-connector-j`) dependency.
2. Set, for example:
   ```
   DB_URL=jdbc:postgresql://localhost:5432/insurewise
   DB_USER=insurewise
   DB_PASSWORD=secret
   ```
   (MySQL: `jdbc:mysql://localhost:3306/insurewise`.) Hibernate `ddl-auto: update` creates the tables. For production, switch to Flyway or Liquibase migrations.
3. Rebuild: `.\start.ps1 -Rebuild`.

## API overview
`/api/auth/{config,google,dev-login,me,logout,mobile/send-otp,mobile/verify-otp}` ·
`/api/users/me` (+ `/settings`, `/email/verify`) · `/api/agencies` · `/api/agent-agencies` ·
`/api/clients` (+ `/{id}/policies`) · `/api/policies/{id}` (+ `/document`, `/renew`, `/extract`) ·
`/api/renewals` (+ `/summary`) · `/api/resources` (+ `/{id}/download`) · `/api/reminders` ·
`/api/notifications` (+ `/unread-count`, `/{id}/read`, `/read-all`, `/run-job`) · `/api/feedback` · `/api/search` · `/api/health` ·
`/api/ocr/{extract,status}` · `/api/policies/{id}/nudge` + `/nudges` · `/api/nudges` · `/api/nudge-template` (+ `/preview`) ·
`/api/families` (+ `/{id}`, `/{id}/members`, `/{id}/members/{clientId}`) · `/api/reports` (+ `/export.xlsx`, `/export.csv`)

## Tests
- `cd backend && mvn test`: parser and template unit tests, plus an OCR test on `samples/hdfc-optima-secure-scan.jpg` (skipped if Tesseract is missing).
- `cd e2e && npm install`, then start both servers on a **fresh database** and run `node verify.mjs`, `node verify-phase2.mjs` (API), `node ui.mjs`, `node ui-phase2.mjs` (browser; set `CHROME_PATH` to your Chrome/Edge, e.g. `C:\Program Files\Google\Chrome\Application\chrome.exe`). `run-all.sh` does all of this with a reset between suites (Linux/macOS).
- `samples/make_samples.py` regenerates the sample policy copies.

## Known gaps
- OCR rules cover common Indian insurer layouts. Unusual layouts, handwriting or very poor photos will need manual edits on the review screen. Add an `InsurerProfile` (or a document-AI service behind `PolicyReader`) to improve accuracy.
- Nudges go through the agent's own WhatsApp/SMS by default, so delivery and replies aren't tracked. That needs a provider such as Twilio, Gupshup or the WhatsApp Business API.
- No SMS provider is set up, so in dev mode the OTP is shown on screen. Email "Verify" just marks the email verified.
- Notifications are in-app only. There is no push, email or SMS.
- Agency logos are 1× crops from the Figma screenshots. Swap in official assets when you have them.

## Icons (Solar only)

Every icon comes from the [Solar icon set](https://www.figma.com/community/file/1166831539721848736) (480 Design, CC BY 4.0),
**Bold and Linear styles only**: Linear for default/inactive, Bold for active/selected (e.g. the active tab).
Data comes from the official `@iconify-json/solar` package and only the icons in use are bundled into
`frontend/src/icons/solar.gen.ts`.

- Draw icons with `<Icon name="home-2-linear" />` (`frontend/src/icons/Icon.tsx`); pass the full Solar name as a literal.
- After adding or changing an icon name run `npm run icons` in `frontend`.
- `npm run lint:icons` (also run by `npm run build` and `npm test`) fails on other icon libraries, emoji or glyph
  icons, hand-drawn `<svg>` outside the allowed files, non-Bold/Linear Solar styles or a stale `solar.gen.ts`.
- Exceptions: brand marks (Google "G", WhatsApp) in `src/icons/BrandIcons.tsx`, insurer logos, and the report charts.

## Renewals: Expired window

A policy shows the **Expired** pill in Renewals for 30 days after its expiry date. After that it is **Lapsed**:
it drops out of the Renewals list (it stays on the client page with a "Lapsed" tag and in Reports).
Change the window with `EXPIRED_WINDOW_DAYS` (`app.renewals.expired-window-days`, default 30).
`GET /api/renewals?bucket=LAPSED` lists the lapsed ones; `/api/renewals/summary` returns `expired`, `lapsed` and `expiredWindowDays`.

## Clients: Policy Type filter

`/clients?type=health,motor` filters clients holding at least one policy of any listed type (multi-select, shareable).
Tapping a category on Home opens Clients with that type applied. API: `GET /api/clients?policyType=HEALTH,MOTOR`
and `GET /api/clients/policy-types` (every category with client counts).

## Share a public link (Windows)

`.\share.ps1` builds the frontend, serves it on :4173 with `/api` proxied to :8080 and opens a Cloudflare quick
tunnel (prints a `https://….trycloudflare.com` link). `.\stop.ps1 -ShareOnly` stops sharing. The link changes each
time and only works while the computer is awake and online.
#   I n s u r e w i s e  
 #   I n s u r e w i s e  
 