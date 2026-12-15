# PAI Canvas

### Turn scattered context into connected, editable work.

PAI Canvas is a visual workspace for thinking and getting work done. Put notes, documents, diagrams, and interactive tools on one infinite canvas, then use a board-aware AI assistant to explore the material and add its results back as editable work.

<p align="center">
  <a href="https://pai-canvas-unwrapped-2026.netlify.app"><strong>Open the live demo</strong></a>
  &nbsp; · &nbsp;
  <a href="docs/hackathon/judge-guide.md">Try the guided walkthrough</a>
  &nbsp; · &nbsp;
  <a href="docs/features.md">Explore all features</a>
</p>

<p align="center">
  <img src="docs/images/board-mindmap.png" alt="A PAI Canvas board with a machine-learning mind map and a rich-text sheet" width="100%" />
</p>

<p align="center"><em>Ideas, notes, and connected topics stay together on one canvas.</em></p>

## Why PAI Canvas?

Most AI tools return a response in a chat window. PAI Canvas gives that response a place to live: the assistant can use the current board as context, create or update canvas content, and help turn an early idea into something you can keep working on.

- **Think spatially.** Arrange notes, shapes, links, documents, diagrams, and nested boards on an infinite canvas.
- **Work with your context.** Ask the assistant to use the board and selected content; turn its answers into editable notes, sheets, diagrams, and tools.
- **Make ideas usable.** Create interactive mini-apps and code or data visualizations alongside the material that inspired them.
- **Start locally.** Create boards without an account. Local boards are stored in the browser and can be used offline.
- **Choose how AI connects.** Use a supported provider with your own key, or configure a managed AI gateway for a hosted deployment.

## See it in action

<p align="center">
  <img src="docs/images/mini-app.png" alt="Interactive mini-apps displayed together on a PAI Canvas board" width="49%" />
  <img src="docs/images/board-shapes.png" alt="A canvas diagram with shapes, labels, and connected ideas" width="49%" />
</p>

<p align="center"><em>Keep generated tools, diagrams, and source material together—and continue editing them.</em></p>

## What you can build

| Workspace content | Examples |
| --- | --- |
| **Boards and notes** | Freeform canvas, sticky notes, shapes, links, images, folders, and nested boards |
| **Long-form work** | Rich-text sheets, code, math, and structured documents |
| **AI-assisted work** | Research, summaries, plans, mind maps, diagrams, quizzes, and board edits |
| **Interactive tools** | React mini-apps, charts, and code-backed experiments |
| **Document research** | Ask questions about PDFs and get answers with citations; OCR and model access require the corresponding configured service |
| **Widgets and feeds** | Weather and market widgets, plus topic-based newsfeeds |
| **Shared work** | Private backups and shareable snapshots; with the full backend, accounts, synchronized boards, and live collaboration |
| **Code sandbox** | Run supported Python or JavaScript experiments through a configured isolated execution service |
| **Personal workflows** | Provider settings, board memories, and an optional Tauri desktop client |

AI and connected-service availability depends on the selected provider and deployment configuration. The public demo highlights the guest workspace, AI-assisted canvas, and Netlify backup and sharing flow; it does not expose every optional integration in the source project.

## Try the live demo

Visit **[pai-canvas-unwrapped-2026.netlify.app](https://pai-canvas-unwrapped-2026.netlify.app/)** and open the **Plan a product launch** starter. It contains fictional sample content and a working task tracker, so you can explore the workflow without connecting a personal provider key.

For a short walkthrough, follow the [judge guide](docs/hackathon/judge-guide.md). It demonstrates using board context, generating editable work, saving a private cloud backup, and publishing a read-only snapshot.

> **Privacy tip:** Treat a published snapshot as public to anyone with its link. Use fictional or non-sensitive content in the public demo.

## Run PAI Canvas locally

### Option 1: Start with a local board

This runs the web interface so you can explore local-first boards. No API server or model key is needed to create and edit a local board.

**Requirements:** Node.js 22 (22.14 or newer recommended) and npm.

```bash
git clone https://github.com/shobhit1kapoor/PAI-Canvas.git
cd PAI-Canvas
npm ci --prefix webui
npm --prefix webui run dev
```

Open [http://localhost:5173/local](http://localhost:5173/local) and create a board. The `/local` workspace uses browser storage; it remains available offline after the app has loaded.

This frontend-only path does not start the Python API, account sign-in, synchronized boards, or hosted AI services. To enable those parts, use the full local stack below or configure the relevant services.

### Option 2: Run the full local stack with Docker

The full stack includes the web app, FastAPI service, PostgreSQL, Qdrant, and Redis.

**Requirements:** Docker with Compose, Node.js 22, and GNU Make. If you do not have Make, use the Docker Compose commands below.

1. Copy the sample environment file:

   ```bash
   cp .env.sample .env
   ```

   On PowerShell, use `Copy-Item .env.sample .env`.

2. Add at least one model provider key to `.env` if you want AI features. `OPENAI_API_KEY` and `OPENROUTER_API_KEY` are supported starting points; other optional services are listed in the sample file. Keep this file private.

3. Start the local profile:

   ```bash
   make up PROFILE=local
   ```

   Or use Docker Compose directly:

   ```bash
   docker compose -p pai-canvas --env-file .env -f build/docker-compose.yml --profile local up -d --build
   ```

4. Open the app at [http://localhost:5175](http://localhost:5175). The API listens on port `8081` by default. The web and API ports are configurable through `.env`; database service ports are defined in the Compose file.

Stop the stack while keeping its data volumes:

```bash
make down PROFILE=local
```

Or:

```bash
docker compose -p pai-canvas --env-file .env -f build/docker-compose.yml --profile local down
```

Read [`.env.sample`](.env.sample) for all available settings and [the deployment guide](docs/hackathon/deployment.md) for additional service configuration.

## AI, storage, and privacy

PAI Canvas supports local work and several deployment shapes. Where data and AI requests go depends on the feature you use and the services you configure.

| Mode | What it provides |
| --- | --- |
| **Local board** | Board content stored in the browser; no account or Python backend required for ordinary editing |
| **Bring your own key** | Connect a supported provider from the app’s settings. Follow the provider-specific flow and review its data policy before use. |
| **Hosted demo** | Guest AI and cloud workspace features are served through the configured Netlify services. Availability follows the demo’s current configuration and service limits. |
| **Full self-hosted stack** | FastAPI, PostgreSQL, Qdrant, and Redis support the account, sync, and collaboration paths when configured. |

Do not commit `.env`, provider keys, database URLs, relay secrets, or private test data. The repository ignores local environment files; use `.env.sample` as a template, not as a place to paste production credentials.

## How the pieces fit together

```mermaid
flowchart LR
  Person[You] --> Web[PAI Canvas web app]
  Web --> Canvas[Canvas and browser storage]
  Web --> Agent[Board-aware AI agent]
  Agent --> Model[Your provider key or configured AI gateway]
  Web --> Functions[Netlify functions, when enabled]
  Functions --> CloudDB[Workspace backups and share snapshots]
  Web -. optional full-stack mode .-> API[FastAPI backend]
  API --> Postgres[PostgreSQL]
  API --> Qdrant[Qdrant]
  API --> Redis[Redis]
  Desktop[Optional Tauri desktop app] --> Canvas
```

The web client is a React and TypeScript application. Its offline-first canvas uses IndexedDB in the browser. The optional Python service provides the account and synchronized-board APIs; PostgreSQL stores relational records, Qdrant stores board content and search data, and Redis handles short-lived coordination. Netlify functions provide the hosted demo’s gateway and cloud-workspace endpoints.

## Deploy your own instance

### Netlify web app and functions

The repository includes a [`netlify.toml`](netlify.toml) with the build command, publish directory, function directory, and API redirects. To deploy your own instance:

1. Import this GitHub repository into Netlify.
2. Provision and configure the Netlify services used by the features you want, including the database and AI Gateway for hosted cloud workspaces and managed guest AI.
3. Set the required environment variables in Netlify’s site configuration. Keep all secrets there; consult [the deployment guide](docs/hackathon/deployment.md) for the current variables and setup notes.
4. Deploy and verify the guest workspace, AI, backup, and sharing flows you intend to offer.

The Netlify configuration builds the web app and functions. It does not automatically provision every external provider account or the optional Python stack. Hosting and AI provider quotas, limits, and pricing depend on the accounts and services you choose.

### Full Python backend

For account-based APIs, sync, and real-time collaboration, deploy the FastAPI service with PostgreSQL, Qdrant, and Redis. The Docker configuration and cloud examples are in [`build/`](build/); use [the deployment guide](docs/hackathon/deployment.md) to configure secrets, origins, and persistence. The public Netlify demo does not require this Python service.

## Development and checks

Install the frontend and root function dependencies separately:

```bash
npm ci --prefix webui
npm ci
```

Common checks:

```bash
# Frontend type checking and linting
npm --prefix webui run check-all

# Frontend test suite
npm --prefix webui run test:run

# Netlify function/runtime tests
npm test

# Netlify TypeScript check
npm run type-check
```

Backend unit tests require Python 3.13 and `uv`:

```bash
cd backend
uv sync --extra dev
uv run pytest test/unit
```

The backend integration tests require their configured database and service dependencies. See the project’s [CI workflow](.github/workflows/tests.yml) and [deployment notes](docs/hackathon/deployment.md) for broader setup details.

## Repository map

```text
backend/       FastAPI API, agent services, model integrations, and tests
webui/         React + TypeScript app, canvas, browser agent, PWA, and Tauri source
netlify/       Netlify functions, database migrations, and runtime tests
build/         Docker Compose files, schemas, and deployment examples
docs/          Feature guides, architecture, decisions, and walkthroughs
scripts/       Build, migration, and development helpers
```

## More documentation

- [Feature catalog](docs/features.md) — detailed product capabilities and code entry points
- [Architecture](docs/architecture.md) — frontend, backend, storage, and sync design
- [Offline-first data model](docs/offline-first-data-model.md) — local storage and synchronization invariants
- [Judge walkthrough](docs/hackathon/judge-guide.md) — a guided tour of the live demo
- [Deployment and verification](docs/hackathon/deployment.md) — service configuration and current deployment notes
- [Contributing](CONTRIBUTING.md) — contribution workflow and code conventions
- [Code of conduct](CODE_OF_CONDUCT.md) — community expectations

## Contributing

Bug reports, documentation improvements, and focused code changes are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and never include secrets or private workspace data in an issue.
