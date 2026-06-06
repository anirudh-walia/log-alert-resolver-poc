# Log Alert Auto-Resolver POC

Automated incident triage: Grafana alert → orchestrator API → LLM root cause + fix → GitHub Issue with **Create Draft PR** button.

## Architecture

```
Grafana ──webhook──▶ Orchestrator API ──creates──▶ GitHub Issue
                           ▲                            │
                           │    dev clicks button     │
                           └──── Create PR link ────────┘
                                    ▼
                              Draft GitHub PR
```

## Quick start

### 1. Prerequisites

| Variable | Purpose |
|---|---|
| `GITHUB_TOKEN` | Create issues + draft PRs (`repo` scope) |
| `OPENROUTER_API_KEY` | LLM inference (optional — defaults to `mock` provider) |
| `TRIAGE_SIGNING_SECRET` | Signs Create PR links |

Copy env template:

```bash
cp .env.example .env
# Edit .env with your tokens
```

Update `orchestrator/config.yaml` — set your GitHub repo URL under `services.demo-app.repo`.

### 2. Run full stack (Docker)

```bash
cd infra
docker compose --env-file ../.env up --build
```

Services:

| Service | URL |
|---|---|
| Demo app | http://localhost:3000 |
| Grafana | http://localhost:3001 (admin/admin) |
| Orchestrator | http://localhost:8787 |
| Loki | http://localhost:3100 |

### 3. Trigger triage (fast path — no Grafana wait)

```bash
curl -X POST http://localhost:8787/webhook/grafana \
  -H "Content-Type: application/json" \
  -d @samples/grafana-firing.json
```

Response:

```json
{ "ok": true, "triageId": "...", "issueUrl": "https://github.com/..." }
```

### 4. Trigger via demo app bug

```bash
# Triggers TypeError logged as ERROR
curl http://localhost:3000/api/users/
```

Wait for Grafana alert (~1 min) → orchestrator webhook fires automatically.

### 5. Create draft PR

Open the GitHub Issue → click **Create Draft PR** badge link → draft PR opens.

Or fetch triage record:

```bash
curl http://localhost:8787/triage/<triageId>
```

## Run orchestrator locally (without Docker)

```bash
cd orchestrator
npm install
LOCAL_REPO_PATH=/path/to/log-alert-resolver-poc AGENT_PROVIDER=mock npm run dev
```

## API endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/webhook/grafana` | Receive Grafana alerts |
| `GET` | `/triage/:id/create-pr?token=...` | Dev-triggered draft PR |
| `GET` | `/triage/:id` | View stored triage JSON |
| `GET` | `/health` | Health check |

## Configuration

### Platform config (`orchestrator/config.yaml`)

Maps Grafana `service` labels → GitHub repos. Owned by platform/SRE.

```yaml
services:
  demo-app:
    repo: https://github.com/your-org/log-alert-resolver-poc
    defaultBranch: main
    issueLabels: [auto-triage, demo-app]
```

### Per-repo config (`.triage/config.yaml`)

Optional hints for code search. Lives in each service repo.

```yaml
service: demo-app
searchPaths: ["demo-app/src/"]
hints:
  - "User errors in demo-app/src/routes/users.ts"
```

### Grafana alert labels

Each alert rule must include:

```yaml
labels:
  service: demo-app
```

## Agent providers

Swap LLM backend via `AGENT_PROVIDER`:

| Provider | Env | Notes |
|---|---|---|
| `mock` | none | Default for POC — no API key needed |
| `openrouter` | `OPENROUTER_API_KEY` | Free-tier models available |

```bash
AGENT_PROVIDER=openrouter LLM_MODEL=google/gemma-2-9b-it:free
```

## Team setup checklist

**Platform team (one-time):**
1. Deploy orchestrator
2. Set secrets in `.env`
3. Edit `orchestrator/config.yaml` service→repo mappings
4. Point Grafana webhook to `{publicUrl}/webhook/grafana`

**Service team (per service):**
1. Add `service: <name>` label to Grafana alerts
2. Optionally add `.triage/config.yaml` to repo
3. Ensure structured ERROR logs

**On-call dev:**
1. Open GitHub Issue
2. Read root cause + fix
3. Click Create Draft PR
4. Review and merge manually

## Project structure

```
demo-app/           Buggy Express service with structured logs
orchestrator/       HTTP API + LLM pipeline + GitHub integration
infra/              Docker Compose: Loki, Promtail, Grafana, all services
.triage/            Per-repo config example
samples/            Sample Grafana webhook payload
```

## Demo bugs planted

- `GET /api/users/:id` — missing validation causes TypeError on empty id
- `POST /api/orders` — allows invalid quantity (0 or negative after coercion)
