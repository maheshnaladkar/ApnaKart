# Deploying ApnaKart

ApnaKart is **one Node service**: the API and the built website are served from the same address, with MongoDB as the only other piece. Pick one of the three routes below.

> **HTTPS is required in production.** Live location sharing (the browser's GPS) only works on `https://` pages (or `localhost`). Every route below gives you HTTPS: Render does it for you; on a VPS put Caddy or Nginx in front.

## Before you start

| What | Why |
|---|---|
| A MongoDB database | [MongoDB Atlas](https://www.mongodb.com/atlas) free cluster, or the `mongo` container in `docker-compose.yml` |
| `JWT_SECRET` | 32+ random characters. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. The server **refuses to start in production** with the example value |
| `CLIENT_URL` | The public address of the site, e.g. `https://apnakart.example.com` |
| (optional) SMTP / Twilio | Password-reset email, receipts, SMS / WhatsApp. Without them messages are printed in the server log. See `backend/.env.example` |

## Route A: Docker on any server (VPS, home server)

```bash
cp .env.example .env            # set JWT_SECRET and CLIENT_URL
docker compose up -d --build    # builds the site, starts the API + MongoDB
docker compose exec app npm run create-admin -- you@example.com "Your Name" "a-strong-password"
```
Open `http://SERVER:5000`. Put Caddy / Nginx in front for HTTPS and set `TRUST_PROXY=true` in `.env`.
Minimal Caddyfile: `apnakart.example.com { reverse_proxy localhost:5000 }`.

Uploads (shop images, partner documents) and MongoDB live in Docker volumes (`uploads`, `mongo-data`): back them up.

## Route B: Render.com

1. Push this folder to GitHub.
2. Render -> New -> **Blueprint** -> pick the repo (it reads `render.yaml`).
3. Paste your Atlas connection string as `MONGO_URI` and your site address as `CLIENT_URL`. `JWT_SECRET` is generated for you.
4. After the first deploy open the service **Shell** and run `npm run create-admin -- you@example.com "Your Name" "a-strong-password"`.

The blueprint attaches a 1 GB disk for uploads (needs a paid plan). On a free plan uploads disappear on every deploy.

## Route C: Plain Node (no Docker)

```bash
npm run build                                  # installs both apps and builds frontend/dist
cp backend/.env.example backend/.env           # edit: MONGO_URI, JWT_SECRET, CLIENT_URL, NODE_ENV=production
NODE_ENV=production npm start                  # serves site + API on PORT (default 5000)
npm run create-admin -- you@example.com "Your Name" "a-strong-password"
```
Keep it running with `pm2 start npm --name apnakart -- start` or a systemd unit.

## Phones and laptops
Once the site is live on HTTPS it can be installed as an app on Android, iPhone and Windows. See `APPS.md` (also covers Play Store / App Store builds).

## After it is up

* `GET /api/health` should answer `{"status":"ok","database":"connected"}`.
* Sign in as the admin -> **Delivery** tab: set delivery charges and partner pay; create categories / approve shops.
* Existing delivery partners start **Offline** and must press *Go online* once.
* Run the logic checks any time: `npm test` (no database needed).

## Settings reference

| Variable | Default | Meaning |
|---|---|---|
| `MONGO_URI` | - | MongoDB connection string (required) |
| `JWT_SECRET` | - | Token signing secret (required, 32+ chars in production) |
| `CLIENT_URL` | `http://localhost:5173` | Allowed website address(es) for CORS, comma-separated |
| `PORT` | `5000` | Port to listen on |
| `NODE_ENV` | - | Set `production` to enforce a strong secret, HSTS and strict CORS |
| `TRUST_PROXY` | off | `true` behind a proxy / load balancer |
| `AUTH_RATE_LIMIT` | `40` | Login / sign-up / reset attempts per IP per 15 min |
| `FRONTEND_DIST` | `frontend/dist` | Folder of the built website |

## Before real customers

* Uploaded files are stored on local disk: use a persistent volume (above) or move to S3 / Cloudinary.
* Online payment is not included (Cash on Delivery only).
* Back up MongoDB regularly (Atlas does this on paid tiers).
* See *Important production work before public launch* in `README.md`.
