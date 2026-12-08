# ApnaKart security notes

## What was fixed in this version (v24)
| Risk | Fix |
|---|---|
| **Stored XSS via image upload.** A shop could upload `x.html` labelled as `image/png`; it was saved as `.html` and served from your own domain, where it could steal logins from `localStorage`. | Extension now comes from the allowed type (`.jpg/.png/.webp`), name is random, `/uploads` is served with `sandbox` + `nosniff` headers (`utils/upload.js`, `middleware/security.js`). |
| No Content-Security-Policy | CSP on in production: scripts only from your own site (`middleware/security.js`). |
| Logins kept working after a password change/reset | `passwordChangedAt` on the user; older tokens are refused. Current device gets a fresh token. |
| JWT algorithm not pinned | `HS256` only, for signing and verifying. |
| Password guessing limited only per IP | Also per account: 8 wrong passwords lock that email for 15 min. Unknown emails take the same time as real ones. |
| Only the login routes were rate limited | Whole `/api` limited to 300 requests/min/IP (`API_RATE_LIMIT`). |
| NoSQL operator injection (`{"$ne":null}`) | `$`-keys and dotted keys are stripped from body, query and params. |
| Passwords over 72 bytes silently cut by bcrypt | Rejected with a clear message. |
| Container privileges | `no-new-privileges`, all Linux capabilities dropped. |

## Before you go live (checklist)
- [ ] `NODE_ENV=production`, `JWT_SECRET` 32+ random chars (server refuses weak ones), `CLIENT_URL` = your https address.
- [ ] `TRUST_PROXY=true` behind Render / Nginx / Caddy. **Without it every visitor shares one IP and the rate limits block everyone together.** The server prints a warning if it is missing.
- [ ] HTTPS only (Render does it; on a VPS use Caddy/Nginx). Do not publish port 5000 directly.
- [ ] MongoDB: Atlas with an IP allow-list, or the compose `mongo` container (not published to the internet by default). For a VPS, enable MongoDB auth and put the user/password in `MONGO_URI`.
- [ ] Create the admin with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables rather than command-line arguments (those stay in shell history). Use a unique 14+ character password.
- [ ] Never commit `.env` (already in `.gitignore`/`.dockerignore`). If a secret was ever shared, rotate it.
- [ ] Back up MongoDB and the `uploads` volume. `uploads/private` holds KYC documents: restrict who can read backups.
- [ ] Run `npm audit` in `backend/` and `frontend/` now and monthly; update `multer`, `express`, `mongoose`, `nodemailer`, `exceljs`.
- [ ] After deploy: `curl -I https://your-site/` should show `Content-Security-Policy` and `Strict-Transport-Security`.
- [ ] Android build: the debug APK is for testing only. Use a signed release build for the Play Store.

## Known limits (not changed)
- Login token is stored in `localStorage` (needed by the Capacitor phone apps). The CSP and sandboxed uploads reduce the XSS risk; moving the web app to `HttpOnly` cookies would be the next step.
- Rate limiting and lockout are in memory: fine for one server process; use Redis if you run several instances.
- Cash on Delivery only; if you add online payment, verify payment webhooks server-side and never trust amounts from the browser.
- Uploaded images are checked by declared type, not by content. Add a magic-byte check (as already done for KYC documents) if you open uploads to more roles.
