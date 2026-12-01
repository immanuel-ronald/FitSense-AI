# FitSense AI privacy and disclosure draft

**Draft for review — not legal advice and not ready to publish unchanged.** Replace every bracketed placeholder, confirm vendor terms and actual production configuration, and obtain jurisdiction-specific legal review.

## Controller and contact

FitSense AI is operated by **[LEGAL BUSINESS / CONTROLLER NAME]**. Privacy and deletion requests: **[PRIVACY / SUPPORT EMAIL]**. Business address, if required: **[POSTAL ADDRESS]**. Do not publish this draft until these are real, monitored contact channels.

## Data handled

- **Measurement profile:** optional body measurements and unit preference. Measurements are saved in the extension's local browser storage. They are uploaded to the FitSense Supabase project only after the user chooses the explicit upload action. Cloud restore and cloud-profile deletion are also explicit user actions.
- **Account data:** Supabase Auth processes account email, password credentials, confirmation/recovery messages, and session tokens. The user enters a password into the extension only for sign-in or deletion reauthentication; the Supabase client sends it directly to Supabase Auth over HTTPS and holds it transiently in form memory. The FitSense backend does not receive or store that password. The extension's Supabase client persists the sign-in session in extension-local browser storage for restart persistence; signing out clears the local session.
- **Shopping page data:** product details, size options and readable chart text are extracted in the current page when a user enables FitSense for that site. Product detections are held temporarily in the extension's session storage for the active tab; manually entered chart text is held in the content script while that page is open. The detector/recommender does not automatically upload profile or product data.
- **Optional AI actions:** after an explicit AI action, the extension sends product name/category, detected available sizes, and visible chart text to the FitSense backend for chart interpretation. The backend forwards that chart request to OpenRouter. A separate AI explanation request can include the selected size result and per-measurement comparison values, which may include body and chart measurements. Do not use these AI actions if you do not want that information sent to the backend and AI provider.
- **Operational metadata:** the API logs request method, path, status, duration, and unexpected error type in structured form. It does not intentionally log request bodies, authorization headers, or tokens. Railway, Supabase, and OpenRouter may create their own operational/security logs under their account settings and terms.
- **Rate-limit state:** the backend temporarily tracks request counters by Supabase user ID in process memory. Counters are not a persisted user profile, reset when the service restarts, and are not shared across replicas.

## Short data-use disclosure draft

FitSense AI uses account information to authenticate users, measurements to provide size recommendations and (only when explicitly requested) cloud sync, and current shopping-page product/chart information to analyze available sizes. Optional AI chart interpretation shares product and chart text with the FitSense backend and OpenRouter. Optional AI explanations can share selected comparison values, including measurements. FitSense does not automatically upload measurement profiles or shopping-page data. The extension requests optional site access only when the user enables it for a site.

## Purpose and sharing

FitSense uses account information for sign-in and explicit cloud profile actions; local page data for size extraction and recommendations; and the disclosed AI request fields only when an AI action is invoked. Supabase hosts authentication and explicitly synchronized profile rows. OpenRouter receives the AI request fields described above through the backend. Review the current privacy, retention, and training/data-use terms of both vendors and configure available controls before production; FitSense cannot state their exact retention or training behavior in this draft.

FitSense does not use a Supabase service-role key in the browser extension. The key is held only by the backend for account deletion. The profile table is protected by owner-only RLS. These controls should still be independently tested on the production project.

## Storage and retention

- Local measurements remain in browser extension storage until the user deletes them or removes the extension/browser profile.
- Fit preference is stored locally. Temporary product detections are stored in session storage and are normally cleared with the browser session/tab lifecycle; manual chart text is held in page memory.
- A cloud measurement row remains in Supabase until the user deletes the cloud profile or the Supabase Auth account is deleted; the database foreign key cascades profile-row deletion on account deletion.
- Users can request hard deletion of their Supabase Auth account from the signed-in extension after re-entering their password and typing `DELETE`. After the backend confirms deletion, the extension signs out locally and attempts to clear local measurements, fit preference, and temporary product cache on that device. The UI reports if local cleanup is incomplete.
- Deletion from one device does not remotely clear extension-local data or session tokens on other devices. Users must clear those devices separately. Supabase notes that deleting an Auth user does not itself immediately invalidate already-issued access JWTs; sensitive backend calls continue to verify sessions with Supabase Auth.
- The API does not intentionally persist request payloads, but provider/hosting logs and vendor retention are subject to their own settings and terms. Confirm production log retention and OpenRouter policy before launch.
- AI request counters are held in process memory, keyed by user ID, reset on restart, and are not durable records.

## Account and data deletion workflow

1. A signed-in user opens account settings, re-enters their account password, and types `DELETE` to confirm.
2. The extension sends the refreshed access token, not a user ID or password, to the backend over the configured API origin.
3. The backend verifies that token with Supabase Auth and uses a server-only service-role key to hard-delete only the verified user's Auth account. The existing foreign key cascades deletion to the associated measurement profile.
4. On a confirmed response, the extension signs out locally and clears profile, fit preference, and temporary product-cache data on the current device. It reports separately if local cleanup fails.
5. Account deletion does not erase third-party operational logs/backups or local data and tokens on other devices. Their retention and deletion timing depend on the relevant vendor settings and terms.

The backend account-deletion key must be configured as a Railway secret before this feature can work in production. Never expose an administrative Supabase key in the extension.

## Extension permissions

- `storage`: store local measurement profiles and temporary session/product state.
- `activeTab` and `scripting`: inject the detector only after the user enables FitSense for the current site.
- Optional `http://*/*` and `https://*/*` host grants: allow a user to enable FitSense on additional storefronts on demand. No content script is installed globally by the manifest.
- Build-generated `host_permissions`: access only the configured Supabase and FitSense API origins.

FitSense should be disabled on sites where the user does not want page content inspected. Avoid granting site access more broadly than needed.

## Decisions required before publication

- Replace all operator/contact placeholders and publish a monitored support process.
- Review vendor contracts, subprocessors, international transfer obligations, retention/deletion controls, and relevant privacy law.
- Configure and exercise account deletion against a disposable production test account; verify the account and cascaded profile are gone and review provider retention behavior.
- Confirm production extension IDs, host permissions, privacy notices, consent text, and store disclosures match the released build.
- Review the AI disclosure immediately before sending chart/comparison data to the backend and OpenRouter.
