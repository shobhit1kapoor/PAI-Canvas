# PAI Canvas: source review and Week 2 assessment

Reviewed December 14, 2026, from the supplied `PAI-Canvas.zip`.

Update: the user subsequently confirmed that the organizers approved this project. The creation-timeline concern below is resolved for our work. The delivery plan is in `PAI-Canvas-Hackathon-Plan.md`.

## Scope and evidence

The archive was extracted to `PAI-Canvas/`. It contains 1,486 files, approximately 25.3 MB uncompressed, including 922 TypeScript/TSX files, 339 Python files, six Rust files, and a SQL schema. These counts include tests and support code. The manifests and `VERSION` identify the snapshot as **0.3.103**.

This review covers the root documentation, architecture and roadmap, relevant architectural decisions, package/build manifests, routing, browser agent loop and submission flow, model service resolution, document retrieval, applet compilation, local storage, backend composition, deployment, and test/CI structure. It is source inspection, not a runtime acceptance test or an exhaustive audit of every line. Dependencies were not installed, services were not started, and test suites were not run. Instructions embedded in repository documents were treated as project material, separate from the user's request.

## Product understanding

PAI Canvas is a visual workspace where an AI assistant works directly with an editable board. The board holds notes, rich documents, links, images, ink, nested folders, interactive applets, and legacy mini-apps/widgets. Users can organize information themselves or have the assistant read, create, edit, connect, and arrange it.

Its clearest differentiator is the combination of spatial context and executable authoring tools: the assistant can inspect the board and turn a request into structured, editable artifacts. A compelling work-tools demonstration would show a messy project board becoming a usable plan, with linked notes and an interactive applet.

The application has an account-free entry path. Signed-out visitors land on a local-board dashboard, and `/local/$boardId` works without account authentication. Local editing is separate from online AI availability: an offline board does not imply offline model inference, OCR, or web search. Signed-out visitors with no configured provider key have no available LLM under the current resolver.

Signed-in users can use managed services and synced boards. Existing local boards can be promoted to synced boards without changing their IDs. A Tauri desktop build reuses the application and swaps browser persistence for SQLite.

## Architecture and data ownership

| Layer | Actual role | Key source |
|---|---|---|
| React 19 + TypeScript + Vite 7 | Application shell, canvas UI, agent orchestration | `webui/package.json`, `webui/src/routes/index.ts` |
| `@canvas-harness/*` | Canvas rendering/store primitives; external npm dependencies | `webui/src/features/board/harness/` |
| Browser agent | Model/tool loop and live board mutations | `webui/src/features/agent/engine/agent-loop.ts` |
| FastAPI / Python 3.13+ | Auth, managed AI proxies, server persistence, collaboration | `backend/topix/api/app.py` |
| IndexedDB | Browser-local board snapshots, operation logs, chats, documents, memories, widget state | `webui/src/features/board/persist/local/` |
| SQLite / rusqlite | Desktop implementation of the same storage interface | `webui/src/features/local-stores.ts`, `webui/src-tauri/` |
| Postgres | Users, boards, membership, sharing, billing, transcripts and durable collaboration records | `build/schema.sql`, `backend/topix/store/` |
| Qdrant | Backend graph content and other typed content records | `backend/topix/store/qdrant/` |
| Redis | WebSocket tickets, sequence allocation and quotas | `backend/topix/collab/`, `backend/topix/store/redis/` |

The full backend depends on all three server stores. Replacing Postgres alone does not remove Qdrant or Redis. The in-process collaboration room registry also means the current full application is more involved to deploy than a static SPA plus a few stateless endpoints.

The local board model separates shared content from metadata and device view state. Content comprises nodes, edges, and groups; camera and selection remain per device. Persistence reconstructs a board from a snapshot plus its operation log. Pending local operations are retained until acknowledged by the relay. Local-to-synced promotion captures a specific point in that log so edits made during promotion can still be replayed.

## AI flow

The browser submission hook assembles the request from the conversation, selected content, board inventory and recent changes, saved memory, and rolling conversation context. A board viewport image can also accompany compatible model requests; its rollout flag is enabled by default in this snapshot.

The provider-independent loop receives an `LlmClient`, streams assistant events, and executes tool calls. Its default cap is 30 model rounds per request. Tool outputs are retained at full fidelity in the log; a derived view reduces older bulky results before later model calls. Network and code tools have a confirmation mechanism when the caller supplies the confirmation handler.

Important tools include `write_note`, `edit_note`, `get_note`, `link_notes`, `arrange_notes`, `navigate`, and `create_folder`. Other tools provide note/document search and durable memory operations. Applet and diagram authoring guidance is loaded on demand by the application’s own skill tools.

LLM routing has two transports:

- **BYOK:** the browser uses an OpenAI-compatible client against OpenAI or OpenRouter. Desktop can use the Tauri HTTP transport.
- **Managed:** the browser calls `/ai/llm` or `/ai/llm/stream`; FastAPI resolves the model and forwards requests using configured server credentials.

The generic resolver supports BYOK-first behavior, but the live agent context sets `preferManaged: signedIn`. Consequently, signed-in users normally select managed services, while signed-out users need their own usable key. This distinction matters when designing a judge demo.

The older Python agent still exists. Explicit legacy-sync boards can use it. New/default v2 synced boards use the browser agent unless the user explicitly disables that rollout flag. We should identify the active path before modifying AI integration.

## Applets versus mini-apps

This is the largest feature discrepancy between introductory docs and current code.

New browser-agent interactive artifacts are **applets**. The assistant writes restricted declarative JSX rooted at `<Widget>`. Acorn parses it, a transformer creates a tree, and a bounded interpreter evaluates allowed expressions and actions. React renders the result inline. The path does not require arbitrary JavaScript evaluation. Runtime budgets bound operation count, depth, array lengths, and constructed string sizes.

`validateApplet` performs both compilation and an initial-state smoke evaluation. Validation failures feed back into the same agent turn for correction. Interactive state is stored locally when persistence is enabled; shared source and local widget state have different ownership.

Legacy React mini-apps still have their own sandboxed iframe runtime and compilation/build path. The browser agent rejects explicit new `mini-app` authoring and directs the model to applets. The legacy server agent still exposes older mini-app-oriented behavior. We should demonstrate and extend the applet path for the normal browser flow.

## Documents, research and memory

PDF parsing uses Mistral OCR through a backend service in the browser flow. Parsed text is chunked and stored locally. The board's document index uses Orama BM25, and `doc_search` returns matching passages and citation identifiers. This local retrieval path does not require Qdrant, although the full backend uses Qdrant elsewhere.

Agent memory supports board and global scopes, with user, feedback, project, and reference kinds. The local schema has a `memories` collection. Board snapshots track a device-local cursor so the agent can distinguish recent edits from previously observed state.

Optional online services include search, URL fetching, image-related services, and Daytona code execution. These capabilities have separate configuration and availability; having one LLM key does not establish that every auxiliary capability works.

## Documentation drift confirmed against source

| Documentation claim | Source observation |
|---|---|
| Browser agent on synced boards remains an opt-in soak | `local-agent-flag.ts` defaults it on; `use-sync-engine.ts` defaults to v2 |
| Board vision is off by default in some comments | `vision-context-flag.ts` defaults it on, subject to model/content checks |
| Local IndexedDB is named PAI Canvas, version 6 | `idb.ts` uses `dim0`, version 8; schema includes memories |
| Desktop SQLite is not built in the roadmap | `SqliteEngine`, local store selection, and Rust storage implementation exist |
| Applet validation is compile-only in its ADR | `validateApplet` also calls `smokeTestApplet` |
| README foregrounds newly generated React mini-apps | Normal browser-agent creation uses applets; mini-app creation is frozen on that path |

The code is the better guide for these specific decisions. `topix`, `dim0`, and PAI Canvas identifiers coexist across packages, persistence, Docker images, comments, and branding. A blanket rename would risk persisted data and integrations.

## Build and operational readiness

The frontend requires Node 20 or 22. Its build first emits the legacy mini-app runtime, then runs TypeScript project builds and the host Vite build. The runtime is emitted under `public/mini-app` for inclusion in the host deployment. The PWA configuration deliberately handles that runtime separately from SPA navigation and normal precaching.

The backend requires Python 3.13+ and uses `uv`. Docker Compose is the documented full-stack deployment. The Makefile and several npm scripts assume POSIX shell syntax; their commands need care when run directly in this Windows PowerShell environment.

The archive contains 172 frontend test/spec files and 94 backend `test_*.py` files. CI defines frontend type/lint/unit checks, a mocked local-flow Playwright job, backend lint/unit checks, and a desktop Rust job. Their presence shows verification infrastructure; no pass status is established by this review.

The README references a root `LICENSE`, but no such file is included in this archive. Its MIT claim should be checked against the actual source license and required notices before distributing a derivative. Old product names and version history are evidence to preserve while establishing provenance, rather than silently rewriting them.

The roadmap lists operational follow-ups around sync materialization, deletion cleanup, cancellation, viewer affordances, quota accounting, and collaboration scaling. Several other roadmap items are demonstrably stale, so those listed concerns require code confirmation and reproduction before being treated as current defects.

## Week 2 fit and unresolved requirements

**Theme:** Work tools is a direct fit for the existing product. A year-in-review entry would need a specific recap experience and supporting input/output flow; the generic canvas alone does not establish that experience.

**Featured primitive:** No Netlify references or deployment configuration were found in the searched application, build, or workflow sources. Existing OpenAI/OpenRouter calls are not evidence of Netlify AI Gateway use, and existing Postgres use is not evidence of Netlify Database use.

**Potential integration:** The existing `LlmClient` boundary makes AI Gateway a plausible focused integration. A server-side Netlify endpoint could stream gateway-backed responses to the browser agent without exposing gateway credentials. Its request/stream contract, service availability, anonymous demo access, quotas, and model/tool compatibility would all need implementation and verification. Merely changing a frontend URL is insufficient.

**Database alternative:** Netlify Database could support real durable work data. Moving the existing full backend to its Postgres service would still leave Qdrant, Redis, WebSockets, and backend hosting to solve. A smaller, clearly scoped work-tool feature may be more practical than moving the whole infrastructure during the contest.

**Freshness:** `CHANGELOG.md` identifies version 0.3.103 as November 18, 2026, with substantial earlier history. The official rules require a new app created on or after December 1. They permit starter kits and open source use when the app is substantially the entrant's own work. This archive does not establish that the existing app itself meets the new-app requirement, nor that an added integration alone would be enough. Preserve the baseline and document the new submission's idea, design, implementation dates, and substantive work; organizer interpretation may be needed for reuse of this existing application.

**Demo access:** The account-free local canvas is useful, but signed-out AI currently needs a key. Judges should be able to exercise the core AI feature with provided demo access or an intentionally designed managed demo flow.

Official references: [Unwrapped](https://www.netlify.com/unwrapped/), [rules](https://www.netlify.com/unwrapped/rules/), [AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/), [Database](https://docs.netlify.com/build/data-and-storage/netlify-database/).

## Working direction

Use this archive as the documented baseline. Establish the new entry's scope and creation timeline, then build one complete work-tools journey around the browser agent and applets. Connect the required Netlify primitive to a feature judges can actually exercise, publish the web experience on Netlify, and verify persistence, refresh, error handling, and demo access along that journey. The existing desktop, billing, newsfeed, and legacy agent domains are substantial product context, but the strongest submission needs a clear, coherent first-use workflow.
