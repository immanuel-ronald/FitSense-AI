# FitSense AI deployment guide

This guide prepares the existing extension and FastAPI service for deployment. It does not publish the extension or deploy to a hosted account. The email callback must be hosted at a public HTTPS URL before production signup can be tested.

## 1. Supabase production project

1. Use a dedicated production Supabase project. Keep email confirmation enabled.
2. In **Authentication → URL Configuration**, set the production Site URL to the origin of the HTTPS callback host and add the exact callback path to Redirect URLs:

   ```text
   https://YOUR_HOST/auth/callback.html
   ```

3. Keep the default confirmation and password-recovery templates. The confirmation callback must be hosted and reachable at that URL. Do not configure a `chrome-extension://` redirect.
4. Apply the existing migration in `supabase/migrations/` to the production project after reviewing it. Confirm the `measurement_profiles` table has RLS enabled, the owner-only policy is present, and no service-role key is used by the extension.
5. Use the project's URL and **publishable** key in the frontend and backend settings below. Never place a Supabase secret/service-role key in Vite environment variables.
6. Test signup, confirmation, sign-in, recovery, explicit profile upload/restore/deletion, and cross-user isolation using two test accounts before accepting real users.
7. Test account deletion with a disposable account: re-enter its password and type `DELETE`; verify the Auth account and cascaded cloud profile are removed and the current device clears its local session/profile/preferences. Other devices must be cleared separately.

## 2. Host the callback page

The callback is `auth/callback.html` in the Vite build. Host the complete `dist/` output on a static HTTPS host so the callback can load its adjacent `assets/` bundle. Choose that host before building; its callback URL must match the Supabase allow-list exactly.

The callback only verifies signup/recovery links. Signup confirmation does not sign the user into the extension or sync measurements.

## 3. Deploy the FastAPI backend to Railway

Create a Railway project and connect the repository. Set the service root directory to `backend`. The checked-in `backend/railway.json` defines the startup command and `/health` health check. Railway supplies `PORT`; `python -m app` binds to it and runs one Uvicorn worker.

Set these variables in the Railway service's **Variables** page (not in Vite or the extension):

| Variable | Value |
| --- | --- |
| `APP_ENV` | `production` |
| `SUPABASE_URL` | Production Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Production Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase server-side service-role key, required only by the backend account-deletion flow |
| `OPENROUTER_API_KEY` | OpenRouter key, stored only in Railway |
| `OPENROUTER_MODEL` | Approved model identifier |
| `CORS_ALLOWED_ORIGINS` | Comma-separated exact `chrome-extension://<id>` origins for the released Chrome and Edge extension IDs |
| `AI_RATE_LIMIT_PER_MINUTE` | Per-user AI request limit; default `12` |
| `AI_RATE_LIMIT_PER_DAY` | Per-user rolling 24-hour limit; default `100` |
| `AI_GLOBAL_RATE_LIMIT_PER_DAY` | Per-instance rolling 24-hour limit; default `1000` |
| `LOG_LEVEL` | `INFO` |

Do not set `CORS_ALLOWED_ORIGINS` to `*`. Do not add localhost origins in production. The API intentionally permits only exact configured extension IDs and HTTPS origins. Add the final extension IDs after they are fixed by the distribution process.

`SUPABASE_SERVICE_ROLE_KEY` is a privileged secret: store it only in Railway's backend Variables, never in Vite variables, the extension, or source control. Production startup requires it for account deletion. The API verifies the caller's access token and deletes only the user ID returned by Supabase Auth; the existing `ON DELETE CASCADE` removes that user's cloud measurement row.

The usage limiter implements an async interface so it can be replaced with a shared atomic store. Its current implementation is in-memory and the Railway configuration runs one worker. Counters reset when the service restarts and are not shared across replicas; this is not durable rate limiting. Keep one replica for this deployment. Before adding workers/replicas or serving significant traffic, provide a shared durable implementation. Configure an OpenRouter account-level spending cap as a separate cost safeguard; application request limits are not a billing guarantee.

For local backend testing:

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m app
```

Check `http://localhost:8000/health`. For production, check `https://YOUR_RAILWAY_HOST/health`. Health reports process availability only; it does not prove Supabase or OpenRouter is reachable.

## 4. Configure frontend production environment

Copy `.env.production.example` to `.env.production.local` and replace placeholders using your own project/host values. Do not commit the local file.

| Variable | Where it belongs | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend `.env.production.local` | Supabase project endpoint |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend `.env.production.local` | Browser-safe Supabase publishable key; exposed in the bundle by design |
| `VITE_SUPABASE_CONFIRMATION_CALLBACK_URL` | Frontend `.env.production.local` | Exact public HTTPS callback URL allowed in Supabase |
| `VITE_FITSENSE_API_URL` | Frontend `.env.production.local` | HTTPS Railway API origin; optional AI actions remain unavailable when unset |

All `VITE_` variables are public and compiled into the extension. Never put OpenRouter, Supabase secret/service-role, or other server credentials in them.

Build and validate:

```powershell
npm ci
npm test
npm run build
npm run validate:extension
```

The production build fails if Supabase configuration or the callback is missing, or if Supabase, callback, or configured API URLs use localhost/insecure HTTP. The build inserts only the configured Supabase and API origins as required host permissions. Site access remains optional and user-granted.

## 5. Package for Chrome/Edge review

Run the production build and validation above, then create a ZIP with `manifest.json` at the archive root:

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\fitsense-extension.zip -Force
```

Before sharing the ZIP, inspect the archive listing and load the unpacked `dist` in a clean Chrome and Edge profile. Verify the extension requests no site access until the user enables it, and verify only the expected API origins are in `host_permissions`.

This repository does not publish the extension. Chrome Web Store/Edge Add-ons accounts, store assets, review, stable extension IDs, and any store-specific declarations remain manual.

## 6. Production smoke tests

1. Open the public callback URL over HTTPS and confirm the FitSense callback page loads.
2. Confirm signup emails use the standard Supabase confirmation flow and land on the exact callback. Try an expired/reused link too.
3. Sign in only after confirmation; test password recovery and sign-out.
4. Verify a fresh profile remains local unless the user presses **Upload local measurements**. Verify explicit restore and cloud deletion.
5. Test account A cannot read or modify account B's profile. Test account deletion with a disposable account and verify only that account and its cloud profile are removed.
6. Enable the extension on one test storefront, confirm it does not run on a different site until explicitly enabled, and check detected sizes/chart before any recommendation.
7. Test AI chart interpretation and AI explanation separately. Confirm manual chart entry and deterministic recommendations remain usable without AI.
8. Check Railway logs for JSON request metadata and ensure they contain no authorization headers, token, body, profile, chart, or OpenRouter key.
9. Confirm `/docs` and `/openapi.json` are disabled in production, and `/health` responds.

The live Supabase, Railway, OpenRouter, Chrome/Edge store, and HTTPS-host checks require the owner's production accounts and are not performed by the local build.
