# Automation

Everything runs on GitHub Actions; nothing extra to host. All scripts live in `tools/` and have no dependencies.

| Workflow | When | What it does |
|---|---|---|
| `ci.yml` | every push / PR | syntax check, all backend tests (no DB needed), frontend tests, production build, Docker image build + boot + `/api/health` |
| `deploy.yml` | after CI passes on `main` | calls the Render deploy hook, waits until `/api/health` reports the database connected |
| `scheduled.yml` | Mondays 09:00 IST; every 30 min | `npm audit` of production dependencies; uptime check that opens an `outage` issue if the site is down |
| `android.yml` | manual | builds the APK (already existed) |
| `dependabot.yml` | weekly / monthly | opens PRs for dependency updates |

## One-time setup (GitHub: Settings -> Secrets and variables -> Actions)
- Secret `RENDER_DEPLOY_HOOK_URL`: Render service -> Settings -> Deploy Hook
- Variable `APP_URL`: e.g. `https://apnakart.onrender.com`
- Optional: Render -> Settings -> turn **Auto-Deploy off**, so only green builds are deployed.
- Optional: Branch protection on `main` requiring the `CI` checks.

Without these two values the deploy and uptime jobs skip themselves.

## Local commands
| Command | Purpose |
|---|---|
| `npm run check` | what CI runs: syntax, all tests, production build |
| `npm run doctor` | verifies Node, installed deps, `MONGO_URI`, `JWT_SECRET`, HTTPS/proxy settings |
| `npm run health` | pings the local server's `/api/health` |
| `npm run release-notes` | groups commits (`feat:`, `fix:`, `docs:`, `chore:`) into notes since the last tag |
