# PAI Canvas — Netlify Unwrapped Week 2 delivery plan

Prepared December 14, 2026. Status: implementation in progress.

Current delivery: the Netlify workspace is live at https://pai-canvas-unwrapped-2026.netlify.app. AI tools, streaming, private backups, published copies, and durable file storage have passed live checks. The original Python stack passed real local database, authentication, embedding, collaboration, and managed-AI checks. Source changes are committed on `codex/netlify-unwrapped`.

Hosting constraint: the user requires free hosting. The complete service exceeded a 512 MB memory limit and passed with 2 GB. The prepared free deployment now targets an Oracle Always Free A1 VM (1 OCPU / 4 GB), with private persistent Qdrant/Redis and HTTPS proxying. Oracle signup/verification, ARM64 runtime validation, and actual backend deployment remain pending. Current evidence and the remaining acceptance matrix are maintained in `PAI-Canvas/docs/hackathon/deployment.md`.

Scope update from the user: retain every existing feature and build on the complete product. Scope-reduction and fallback language in the original plan is superseded. The FastAPI backend, real-time collaboration, provider options, document tools, newsfeeds, desktop support, and all existing editing surfaces remain part of the project. Netlify integration is additive.

## Accepted context

The user has spoken to the organizers, who approved this project. Creation-date eligibility is settled for this work. The source archive is the baseline for tailoring PAI Canvas into a Week 2 entry.

Theme: **Work tools**. Proposed pitch: **Turn a messy project brief into an editable workspace—with a plan, decisions, and interactive tools on one canvas.**

Primary featured primitive: **Netlify AI Gateway**, powering the board-aware assistant and applet generation. Target second primitive: **Netlify Database**, powering real cloud save/restore and published board snapshots. Using both is a product choice; the contest requires at least one featured primitive to power a core feature.

The published deadline is December 14, 2026 at 11:59 p.m. Pacific / December 15 at 1:59 a.m. Chicago. At planning time there were approximately seven hours remaining. Work is ordered by readiness, with a release buffer. Any organizer-provided deadline extension supersedes this assumption.

## The experience we are shipping

The visitor opens a clear PAI Canvas landing page and chooses **Try a project workspace**. A private, editable copy of a curated sample opens immediately. There is a blank-board path for their own work. Managed AI works without asking visitors to obtain a provider API key.

The sample contains a realistic fictional product-launch brief, constraints, stakeholder notes, and open questions. The user asks the assistant to organize it into a launch plan. The assistant adds editable notes and connections, identifies missing information, and creates a working task-tracker applet. A follow-up changes a constraint, and the assistant updates the relevant work.

The user edits the board, refreshes to demonstrate persistence, and uses cloud save and share. A share URL opens an explicitly published, read-only snapshot in a clean browser; a recipient can duplicate that snapshot into their own workspace. Private drafts stay separate from published snapshots.

Primary demo: brief → plan → interactive tracker → targeted revision → save → share.

Additional starter prompts use the same tools: meeting notes → decisions/actions, and research notes → decision brief. They are secondary entry points, not separate agent systems.

## Architecture decision

Use the existing React application, canvas, browser agent, applet compiler/interpreter, and local persistence. Add a Netlify runtime adapter and server endpoints at their existing interfaces.

```mermaid
flowchart LR
    U[Browser: PAI Canvas] --> L[IndexedDB: local edits and recovery]
    U --> A[Netlify Functions: session and AI API]
    A --> G[Netlify AI Gateway]
    U --> S[Netlify Functions: cloud boards and shares]
    S --> D[Netlify Database]
```

The submission's central journey is self-contained on Netlify. The existing full Python deployment remains an available deployment mode. Its multiplayer and auxiliary services can be exposed when a configured backend is proven healthy; the submission interface must accurately reflect actual available services.

Cloud snapshot persistence is a distinct feature from the current WebSocket relay. Reuse the native board content serialization and local repository APIs; do not mark a cloud snapshot as a v2-synced board or route it through `/boards/:id` without implementing that route's backend contract. Load cloud work into a local board, track cloud revision metadata separately, and label the status **Saved locally / Saving to cloud / Saved to cloud / Save conflict** as appropriate.

Alternative: host the complete FastAPI + Qdrant + Redis stack and connect it to Netlify. This preserves the existing full server feature set but adds several deployment dependencies. It becomes useful if a working deployment already exists; it should not block the core judge journey.

## Phase 1 — Reproducible build and Netlify configuration

1. Establish a Git baseline for the extracted snapshot and an implementation branch before code edits.
2. Install locked frontend dependencies with a supported Node version. Check availability of the external canvas-harness packages immediately.
3. Run the existing type check and build; record baseline failures separately from new regressions.
4. Add `netlify.toml`, build/publish settings, explicit API routing ahead of the SPA fallback, and minimal runtime configuration. The build includes the legacy mini-app asset required by the current pipeline.
5. Add a deployment-mode capability descriptor so model listing, startup, and the demo do not contact the default localhost backend. Audit automatic requests from home, board, agent, settings, and auxiliary widgets.
6. Prepare a minimal deployment to activate Gateway, then verify the live runtime once account access and the concrete preview are available.

Completion: production build succeeds; a Netlify URL loads home and a nested local-board URL directly; core requests use the intended runtime; no missing assets or localhost dependency in the primary journey.

## Phase 2 — Working Netlify AI Gateway integration

1. Add a Netlify LLM adapter that implements the existing `LlmClient` boundary. Reuse the agent's OpenAI-shaped messages/tools and current streaming event contract.
2. Implement server-side model listing and streamed model calls. Keep a small allowlist of models with verified tools and vision support. Select a reliable default from live checks.
3. Add a guest session path, separate from the existing account JWT refresh flow. Preserve full-deployment auth behavior through the adapter boundary.
4. Route all auxiliary LLM calls in this deployment mode through the same Gateway transport: board title, purpose, context summaries, and conversation compaction. Audit these calls rather than assuming the main loop covers them.
5. Enforce request validation, bounded message sizes, output tokens, model rounds, upstream timeout and cancellation. Preserve tool-call identifiers and NDJSON framing across chunks.
6. Add durable atomic quota accounting for guest runs and a shared usage ceiling. Include per-session and per-IP controls; a cookie reset must not bypass the site-wide ceiling. Count retries consistently by request/run ID. Anonymous session access alone is not an abuse control.
7. Verify genuine Gateway routing using the actual Netlify environment and usage evidence. Explicitly configure Gateway credentials/base URL server-side where necessary; user-supplied provider env vars can change automatic routing.
8. Show useful progress, retryable failures, cancellation, and a quota message while keeping already-created board content usable.

Completion: a fresh browser with no provider key can ask for a plan and applet, see streaming/tool progress, and get real editable artifacts. A second request sees the board and changes existing content. Secrets never appear in the browser bundle. A timed-out/cancelled request leaves the composer usable.

## Phase 3 — Netlify Database cloud save and share

Implement this after the live AI loop works. Use versioned migrations and the native board snapshot envelope.

Proposed minimum records:

- `guest_sessions`: opaque session credential hash, expiration, usage metadata.
- `canvas_boards`: ID, owner session ID, title, schema version, JSON content envelope, revision, timestamps.
- `canvas_shares`: hashed share token, immutable published snapshot, board reference, creation/revocation metadata.
- `ai_runs` / quota records: scoped request identity, usage reservation/completion, expiration/retention metadata.

Proposed endpoint contracts:

- Create/read guest session using an opaque, Secure, HttpOnly cookie with appropriate SameSite policy.
- Create/list/read/update/delete owned boards; server verifies ownership for every operation.
- Save includes `expectedRevision`; a conditional update returns the new revision or `409` on conflict. Never silently overwrite a newer cloud version.
- Publish an explicit share snapshot; read it by an unguessable token; revoke it as owner. Share access does not confer write access.
- Duplicate a published snapshot into the recipient's own local board with a new identity.

Client behavior: local edits commit first. A failed cloud save retains them and shows a retryable status. The saved envelope includes supported board content, selected board chat history, and persistent applet state where the user expects it. Camera/selection stay device-local. Global memories, provider credentials, and unrelated boards are excluded. Large binary/document attachments require an explicit size policy; unsupported attachments must be reported rather than silently dropped. Document Q&A is exposed only if its ingest and restoration path is verified.

Guest ownership provides same-browser return access. Cross-device use comes through published share snapshots; account-based ownership recovery is not implied by an anonymous session. Explain that distinction in the interface.

Completion: edit/save/refresh restores equivalent content and applet state; a different session cannot enumerate or edit a private board; a public share loads read-only; revoked links stop loading; stale saves return a visible conflict; database/network failure does not erase local edits.

## Phase 4 — Product tailoring and polish

1. Rewrite the first screen around a concrete work outcome. Primary actions: try sample, start blank, open saved work.
2. Create one meticulously prepared project-launch sample with fictional data and a visible reset/duplicate action. Each visitor receives their own copy.
3. Tune the assistant's work-tools instructions to produce compact, legible boards, useful links, explicit assumptions, and working applets. Distinguish user data from instructions in board and document context.
4. Add starter prompts for a launch plan, a task-tracker applet, and a constrained follow-up edit. Use existing tools wherever possible.
5. Fit/center newly generated content and check note spacing, readable labels, applet interaction, sheet editing, and long responses.
6. Ensure the main interface accurately reports available capabilities. Search, OCR, code execution, collaboration, and auth flows require real configuration and verification before being offered as working actions.
7. Check loading/empty/error states, keyboard access, contrast, focus, desktop and narrow layouts. Explain the desktop-oriented canvas if phone editing is limited.
8. Correct visible branding, title, favicon, metadata, social preview, and applicable documentation. Preserve internal storage identifiers unless a real migration is implemented.
9. Add a concise privacy notice explaining what is sent to AI and what is saved/published. Reconcile source license notices from authoritative project material.

Completion: a first-time visitor can discover the main workflow and reach a useful editable result without setup guidance; every visible primary action works and errors are actionable.

## Phase 5 — Verification and release

Run checks appropriate to changes, then perform the exact live demo journey. Separate mocked/local evidence from real Gateway/Database checks.

Required checks:

- Existing frontend type, lint, unit and production-build checks; targeted regression tests for changed interfaces.
- Gateway streaming split across arbitrary chunks, tool-call assembly, abort, invalid input, upstream error and quota rejection.
- Database owner isolation, optimistic conflicts, repeated request accounting, share revoke, and recovery from failed save.
- End-to-end: fresh session → sample → real AI → applet interaction → follow-up → local refresh → cloud restore → clean-browser shared snapshot → duplicate.
- New browser session, direct deep links, warm PWA reload after a deployment, browser console and failed-network-request inspection.
- Verify the sample is isolated between visitors and the primary path has no hidden localhost/self-host dependency.

Release after a concrete preview is available for review. Record the final source revision, production URL and deploy ID. Check actual AI and DB operation on that production deployment, then preserve the submitted deployment through judging. Netlify Database migration compatibility and data recovery need consideration before any rollback; code rollback does not undo schema changes or user data.

## Phase 6 — Submission package

- Final app name and one-line description.
- Short problem/solution statement and the Work tools theme selection.
- Precise Netlify primitive explanation backed by the delivered behavior.
- Live Netlify URL, correct team slug, entrant details and optional repository link.
- README with setup, environment variable names, architecture, actual supported capabilities, and a short judge walkthrough.
- Screenshots of the brief, generated plan and interactive applet; an approximately 90–120 second demonstration recording.
- Demonstration script: open sample; ask for plan; use applet; make a follow-up change; save; open shared result.
- Maintain public free access through December 31 under the published requirements, with enough usage capacity for judging.

Draft primitive description, to be used only after implementation is verified:

> Netlify AI Gateway powers PAI Canvas's board-aware assistant, which turns project briefs into editable plans and interactive applets. Netlify Database stores cloud workspaces and published snapshots that users can reopen and share.

Submission is a separate final action after the release and entry fields are concrete. Publishing or submitting is not implied by this planning document alone.

## Priority and time discipline

Indicative budget, to be revised after the baseline build: 30 minutes build/platform setup; 75 minutes live Gateway integration; 75 minutes cloud persistence/sharing; 60 minutes product/demo polish; 60 minutes verification and repairs; 45 minutes submission assets; remaining time for deployment and final checks. These are planning limits, not completion guarantees.

The release gate is a functioning browser canvas, genuine Gateway-powered artifact creation, accessible demo, correct Netlify deployment, and verified persistence for the features claimed. Both primitives are the target. If the database work threatens this gate, ship the already-verified Gateway entry and retain local persistence; remove cloud-save/share claims and unfinished actions. Additional model choices, supplementary templates, document ingest, and multiplayer work follow only after the central flow passes.

## Account dependencies to collect when implementation reaches them

Netlify project/team selection and access; usable credit-based plan and AI enabled; repository location/visibility; entrant/team fields for the form. Inspect existing connected tools and local authenticated CLI state first. Never ask for API secrets in chat. Prepare the runnable local result and exact environment settings before any required account step.

## Official references

- [Event and Week 2 themes](https://www.netlify.com/unwrapped/)
- [Submission, judging and release requirements](https://www.netlify.com/unwrapped/rules/)
- [AI Gateway runtime configuration](https://docs.netlify.com/build/ai-gateway/overview/)
- [Netlify Functions](https://docs.netlify.com/build/functions/overview/)
- [Database setup](https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/)
- [Database API](https://docs.netlify.com/build/data-and-storage/netlify-database/api/)
