# FitSense AI

FitSense AI is a privacy-first clothing fit assistant. This repository implements the **MV3 extension**, **local measurement profile**, **universal product and visible size-chart extraction**, a transparent **measurement-based size recommender**, optional **Supabase authentication and measurement sync**, and an optional **FastAPI/OpenRouter chart interpreter**. Camera measurement is not enabled.

## Current structure

```text
.
├── public/manifest.json          # Chromium Manifest V3 configuration
├── src/
│   ├── adapters/                 # Universal extraction plus optional retailer enhancements
│   ├── auth/                     # HTTPS/local Supabase callback page
│   ├── background/               # MV3 service worker
│   ├── components/               # Popup, product card, auth and measurement profile UI
│   ├── content/                  # Opt-in scanning, dynamic-page monitor and recommendation overlay
│   ├── options/                  # Profile/options page
│   ├── popup/                    # Extension popup
│   ├── recommendation/           # Deterministic size ranking and comparison explanations
│   ├── services/                 # Local storage and Supabase client/data services
│   ├── shared/                   # Extension messaging types
│   ├── types/                    # Profile, Supabase database and measurement types
│   └── utils/                    # Unit conversion and validation
├── supabase/
│   └── migrations/               # Measurement profile table and RLS policy
├── backend/
│   ├── app/                      # FastAPI OpenRouter chart interpreter
│   └── tests/                    # API authentication and AI-result validation
├── index.html
├── options.html
└── vite.config.ts
```

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- Chrome or Microsoft Edge for loading the extension

## Install and run

```sh
npm install
npm test -- --pool=threads --maxWorkers=2
npm run build
npm run build:development
npm run dev
```

`npm run dev` starts the Vite web preview; extension APIs such as `chrome.storage` are available in the built extension, not in a normal browser preview.

## Load the extension

1. Run `npm run build:development` for a local extension build. `npm run build` is the production build and requires production HTTPS values in `.env.production.local`.
2. In Chrome, open `chrome://extensions`; in Edge, open `edge://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the generated `dist` folder.
5. Pin FitSense AI, open its popup and choose **Set up my profile**.

The extension does **not** scan websites at install time. On a shopping page, open the popup and choose **Enable FitSense on this site**. Chrome/Edge grants access only to that origin; FitSense injects its generic detector there and reuses the grant on later visits. Disable access from the same popup. It uses `activeTab`, `scripting`, and optional host permissions rather than installing with access to every website. Avoid enabling it on pages you do not want analyzed.

The detector prioritizes JSON-LD/Schema.org product data, then Open Graph and semantic metadata, then visible DOM/product controls. It recognizes clothing context, available size controls, visible HTML and accessible semantic table/grid charts, and size-guide controls/links. After a size-guide control is clicked, the content observer performs follow-up scans for newly rendered chart content. Myntra, Amazon India, H&M and Zara adapters remain as retailer-specific enhancements, not a site allowlist.

## Universal extraction and recommendations

- A detected size chart must expose size rows, recognizable measurement labels, and cm/in units in the column heading or chart heading. Labels include common variants such as front/body length and across shoulder; values are normalized to centimetres. Body charts are compared directly; finished-garment charts use disclosed, approximate fit-ease assumptions. If body-versus-garment type remains unknown, FitSense withholds the recommendation rather than assuming a chart type.
- Recommendations are deterministic and limited to detected available product sizes. The overlay reports recognized chart columns, extracted rows, available-size matches, comparable profile measurements, missing chart/profile data, confidence, and the reason a recommendation is withheld or shown. T-shirt recommendations require a comparable chest measurement; measurements are never invented.
- If no chart is visible, the overlay says so, notices size-guide links/buttons, and supports a user-pasted CSV/TSV chart. Open the size guide on the retailer page to let the observer inspect its rendered table. FitSense does not click page controls or fetch separate pages automatically.
- Generic extraction is covered by mocked Shopify-like, WooCommerce-like, custom storefront and legacy retailer fixtures. This tests those fixture layouts only; it does not certify those platforms or every store. International label recognition is best-effort, not full translation.
- Image-only charts/OCR, charts on a separate page that is not opened, mixed/ambiguous units, inaccessible/authenticated pages, and unusual canvas-rendered content are not extracted. Use the manual chart entry. Dynamic scanning is debounced and capped; a platform that does not expose product data in accessible DOM may remain unsupported.
- Product and chart data remain in the extension’s current tab/session state. Deterministic recommendations do not upload body profiles or product details.

## Optional OpenRouter chart assistance

The regular extractor and recommender work without AI. For difficult visible HTML tables, the popup offers **Interpret chart with AI** only when a backend URL is configured, and requires a deliberate click. That request sends only product name, category, available size labels, and visible chart text; body measurements are not sent. A separate **Explain comparison with AI** action sends only the selected per-measurement comparison values after another explicit click, never the full profile. The FastAPI service validates the Supabase access token, keeps the OpenRouter key server-side, rate-limits users, and rejects unverified chart sizes/values or explanations that add a size or numeric measurement. Deterministic code still performs size ranking and the AI cannot change the result.

1. Create a private `backend/.env` from `backend/.env.example`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `OPENROUTER_API_KEY`, and optionally `OPENROUTER_MODEL`. Use no Supabase service-role key. `.env` files are ignored by Git.
2. From `backend`, create and activate a Python virtual environment, install dependencies, and run the API:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements-dev.txt
   python -m app
   ```

3. Set `VITE_FITSENSE_API_URL=http://localhost:8000` in the frontend `.env.local`, rebuild with `npm run build:development`, and reload `dist`. The build adds only that configured API origin to extension host permissions. For local extension API calls, configure the exact unpacked extension origin in backend `CORS_ALLOWED_ORIGINS` if the browser enforces CORS. For deployment, use HTTPS and configure the exact released extension origins.
4. Open `/docs` on the local API to inspect its schema. AI requests require a confirmed, signed-in Supabase session. When the backend/key is not configured or the AI result cannot be validated, use the manual chart entry.

Backend tests: run `python -m pytest -q` from `backend`.

## Measurement privacy

Measurements are optional, validated and stored locally in the extension's storage area (or local browser storage in web preview). Values are normalized to centimetres. Cloud sync is opt-in per action: sign-in alone does not upload measurements, and the user explicitly chooses upload, restore, or cloud deletion. The Supabase table uses RLS so authenticated users can only access their own row. Use **Delete saved measurements** to clear the local profile.

## Supabase setup

1. Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. For Chrome/Edge extension testing, also set `VITE_SUPABASE_CONFIRMATION_CALLBACK_URL=http://localhost:5173/auth/callback.html`. Production builds must use the corresponding hosted **HTTPS** callback URL. The publishable key is intended for browser clients; never use a Supabase secret/service-role key in the extension.
2. Apply [`supabase/migrations/20261129000000_create_measurement_profiles.sql`](</C:/Users/Immanuel Ronald/5 BTCS/Projects/FitMatee/supabase/migrations/20261129000000_create_measurement_profiles.sql>) to the Supabase project using its SQL Editor or Supabase CLI. It creates the measurement-profile table, field-range constraints, grants, and owner-only RLS policy.
3. Keep Supabase **Confirm email** enabled. In Auth → URL Configuration, allow the exact localhost callback above and your production HTTPS callback URL. Do not add a `chrome-extension://` confirmation redirect.
4. Leave Supabase's default **Confirm signup** email template unchanged; it uses `{{ .ConfirmationURL }}` and does not require custom SMTP. Email-link requests use a separate non-persistent implicit flow, so the standard confirmation endpoint can return session tokens to the callback without sharing the extension's PKCE verifier. The callback accepts Supabase's `type=email` session response, query/fragment tokens, and PKCE codes (with their flow ID when present); it removes callback credentials and never persists a signed-in session. Normal extension sign-in remains PKCE and persistent, and users must sign in separately after confirmation. Leave the default **Reset Password** template in place as well if using password recovery.
5. Run `npm run dev -- --host localhost` and leave it running for local email callback tests. Run `npm run build:development`, then load/reload `dist` in Chrome or Edge. The build adds only the configured Supabase project origin to MV3 host permissions; rebuild and reload if that URL changes.
6. Open **Set up my profile** in the extension, create an account, and click the confirmation email. The localhost callback should report success and instruct you to return to the extension and sign in. Then use the explicit sync actions to upload, restore, or delete cloud measurements.

`.env.local` is ignored by Git. `.env.example` contains variable names and the local callback default; it contains no credentials.

## Production readiness

- Production builds reject missing Supabase settings, localhost callback/API URLs, and insecure non-local URLs. Configure `.env.production.local` from [`.env.production.example`](.env.production.example).
- Validate the generated Manifest V3 package with `npm run validate:extension`.
- Follow the [deployment guide](docs/deployment.md) for Railway, Supabase, HTTPS callback hosting, production builds, packaging, and smoke tests.
- Review the [privacy and disclosure draft](docs/privacy-and-disclosures.md) and replace every placeholder before publishing.
- Account deletion is not currently self-service; the draft describes the existing manual support path and identifies this as a production-launch dependency.
