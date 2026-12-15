# Deployment and verification

## Current evidence

- Netlify site: https://pai-canvas-unwrapped-2026.netlify.app
- Real live checks: AI creates a sheet using board context; complete private backup saves; published preview opens; an independent copy restores the board and conversation.
- The live assistant generated an interactive risk register from the launch brief. A manually added fourth risk survived a reload, alongside the original notes and checklist. A clean visitor session verified the corrected starter framing.
- Frontend: 169 test files, 1,719 tests passed. TypeScript, ESLint, and the production build passed. The launch template's first-view framing was checked in a desktop browser; the brief, constraints, and task tracker fit together, and the checklist remains interactive. Live Stop behavior was verified.
- Backend: 830 unit tests passed after durable file changes. Ruff passed.
- Netlify runtime: seven tests passed, including real local PostgreSQL ownership/conflict/publication/revocation/quota checks and native Claude image/tool-result/stream conversion.
- Live model checks: OpenAI, Gemma, DeepSeek, and native Claude responses passed. Claude streaming, fragmented tool calls, and a follow-up tool-result conversation also passed.
- Live file storage: unauthorized and malformed requests were rejected; a generated multipart file restored from Netlify Blobs with its integrity check passing.
- Hosted backend database: its dedicated writable branch connected successfully with TLS; a transactional schema-write check rolled back cleanly.
- Full Python stack: real PostgreSQL, Qdrant, Redis, signup/signin, note persistence with local semantic embeddings, two WebSocket peers, and authenticated managed AI through Netlify Gateway passed.
- Linux image built with the committed lockfile and cached model weights. Complete smoke passed with a 2 GB memory limit. A 512 MB run was OOM-killed during managed AI after collaboration succeeded. Do not provision the full service on a 512 MB plan.

## Local development

Use Python 3.13, uv, Node 22, and Docker. Keep secrets in ignored `.env` / `.netlify` state.

```powershell
docker compose -f build/docker-compose.hackathon.yml up -d
npm ci
cd backend
uv sync --extra dev --extra local-embeddings
npm --prefix scripts/mini-app-compiler ci
uv run python -m topix.api.app
```

The backend’s env-file argument is resolved relative to the project root. The default `.env` is correct. In separate terminals, run `npm run dev:api` from the project root and `npm run dev` from `webui/`. Set `VITE_API_URL` to the local Python API and `VITE_NETLIFY_ENABLED=true`. The Vite proxy forwards guest routes to port 8890. Local AI still requires an explicitly configured Gateway or an existing BYOK key; it never silently uses direct provider billing.

Use the local Compose ports: PostgreSQL 15432, Qdrant 16333, Redis 16379. Set `EMBEDDING_PROVIDER=local` to use the optional multilingual ONNX embedder. It has 384 dimensions and an isolated `pai_local_multilingual_v1` collection; the existing provider embedder and its original collection remain unchanged by default. Changing a collection’s embedding provider requires deliberate reindexing.

```powershell
npm run db:migrate
npm test
cd backend
uv run pytest test/unit
uv run python scripts/smoke_hackathon.py
```

Set `DATABASE_URL` when running runtime integration tests. Without it, the two PostgreSQL tests intentionally skip. CI supplies PostgreSQL and runs all five. The smoke script creates local disposable test accounts, restricts its target to localhost, and stores their credentials only in ignored state.

## Hosted complete stack: free-only budget

The judge demo is already deployed at https://pai-canvas-unwrapped-2026.netlify.app and does not depend on the Python VM. It demonstrates the guest canvas, real AI, local editing, Netlify cloud backups, and published snapshots. The complete Python-backed account and collaboration stack remains available in the source, but is not part of this public demo path while free compute capacity is unavailable. See [the judge walkthrough](judge-guide.md).

The intended deployment uses one Oracle Cloud **Always Free** A1 VM, Ubuntu 24.04, **1 OCPU / 6 GB RAM / default 46.6 GB boot volume**, with Docker Compose. Netlify serves the frontend, Gateway, SQL workspaces, and durable uploads. Qdrant and Redis run privately on the VM with persistent volumes. No paid backend has been provisioned.

Oracle currently allows 2 OCPUs, 12 GB RAM, and 200 GB combined boot/block storage within its Always Free allowance. Use only explicitly eligible resources in the tenancy’s home region. Do not upgrade the account or consume trial-only resources. Capacity is not guaranteed; idle resources may be reclaimed. See [Oracle’s current limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

The Oracle account is signed in and has no block or boot volumes. VM creation was attempted in all three Chicago availability domains, and Oracle returned an A1 out-of-capacity error each time. The VM and backend therefore do not exist yet. Oracle says home-region capacity can take several days to return; it recommends trying again later. We will retry this free configuration when capacity is available. See [the signup FAQ](https://www.oracle.com/cloud/free/faq/).

1. Complete Oracle signup/login, then provision the eligible VM using `build/cloud-init.hackathon.yml`. Restrict SSH to the administrator’s IP; expose only ports 80/443 publicly. Qdrant, Redis, and the API’s container port stay private.
2. Upload the project and a private backend environment file. `build/backend-cloud.env.example` lists required values. Use the separately prepared Netlify database branch’s writable owner DSN, preserving TLS parameters. Do not use the production read-only connection.
3. Supply `PAI_BACKEND_RELAY_SECRET`; use the same private value as the backend’s `OPENAI_API_KEY` for the Gateway relay. The actual Netlify Gateway key remains inside Netlify Functions. Existing optional providers retain their configuration paths.
4. Set `PAI_ENV_FILE` to the private file’s absolute path and `PAI_API_HOST` to a DNS hostname pointing to the VM. `build/docker-compose.cloud.yml` supplies the full API, cached multilingual embedding weights, persistent data volumes, health checks, bounded logs, and Caddy HTTPS/WebSocket proxying.
5. Start `docker compose -f build/docker-compose.cloud.yml up -d --build`. `PORT` takes precedence over `API_PORT`. The cloud profile opts into local embeddings and its separate vector collection; other deployments retain the original provider default.
6. `PAI_BLOB_STORE_URL` enables a second durable file copy in Netlify Blobs. Three-megabyte immutable chunks preserve larger uploads within function payload limits. Manifest commit and SHA-256 verification prevent a partial upload from appearing successful.
7. Verify `/utils/ping`, signup/signin, synced boards, two-peer edits, reload persistence, AI, and file restoration against the actual host. Set Netlify’s `VITE_API_URL` to the HTTPS backend and rebuild. Restrict `CORS_ORIGINS` to authorized app origins.
8. Maintain VM/data backups. Free capacity and idle reclamation remain operational limits; they are not an uptime guarantee.

The Compose configuration validates locally. The Linux x64 API image passed the complete signup, SQL board, Qdrant note, local embeddings, Redis ticket, two-peer WebSocket, and managed AI smoke under a 1 GiB memory limit. That run peaked at the full 1 GiB; under a 768 MiB limit, it was OOM-killed during collaboration. The current image uses local multilingual ONNX embeddings, whose model files occupy roughly 241 MiB before runtime memory. A1 has ample Always Free RAM, but Oracle has no host capacity across the three home-region availability domains. The image's ARM64 build/runtime and actual hosted backend still need verification.

## Release acceptance

| Area | Evidence / next check |
| --- | --- |
| Local canvas and all editing surfaces | Original code retained; existing frontend suite passes |
| Guest AI and work starter | Live sheet creation, risk-register generation, row editing/reload, and Stop verified |
| Private backup and public copy | Live browser flow and real-SQL ownership/conflict tests pass |
| Applets and companion state | Working seeded applet; full-envelope restore tests pass |
| Judge demo path | Deployed and verified without the Python VM: guest AI, local canvas, Netlify database snapshots and share flow |
| Original auth, sync, collaboration | Real local stack and two-peer smoke pass; external host pending; original implementation retained |
| File durability | Chunk/integrity unit tests and live multipart restoration pass; complete hosted restart check pending |
| PDF OCR, external search, sandbox execution, email, Google, Stripe | Original integrations retained; their provider accounts/credentials remain configuration requirements |
| Desktop | Original Tauri source and storage retained; signed desktop release not produced in this pass |
| Submission | Final recording, submission copy, host verification, and organizer form entry remain |

Do not claim complete submission readiness until the pending live-host and integration checks are resolved. Never place provider keys, database DSNs, relay secrets, or test credentials in source control or the public submission.
