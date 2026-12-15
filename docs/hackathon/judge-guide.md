# PAI Canvas · Work tools

PAI Canvas turns scattered project context into editable work on an infinite canvas. Its assistant can read notes, connect decisions, and create interactive tools beside the evidence they came from.

## Judge demo

Open the live Netlify demo and choose **Plan a product launch**. No account, Python VM, or external backend is needed for this guest walkthrough. The demo uses local browser storage for the editable canvas and Netlify services for guest AI, private backups, and shareable snapshots. Use fictional sample content; do not enter secrets or personal data. This path is already deployed and verified.

The judge walkthrough focuses on the work canvas, context-aware AI, editable outputs, the interactive checklist, and cloud copy/share flow. It presents the strongest complete hosted experience without claiming that every existing integration has been deployed. The full account, sync, collaboration, and provider integrations remain in the project and can be enabled later when a suitable backend host and credentials are available.

## Three-minute walkthrough

1. Open https://pai-canvas-unwrapped-2026.netlify.app and choose the product-launch workspace. It contains fictional project information and a functioning task tracker.
2. Ask: **“Create a sheet called Launch next steps with three concrete actions from the brief and constraints.”** Watch the assistant use board context and add an editable sheet.
3. Ask: **“Create an interactive risk register with risk, owner, severity, and mitigation. Start with the risks implied by this launch.”** This exercises generation of a work tool. Inspect and edit the result. AI output varies; use Stop to cancel a slow turn.
4. Edit a note or a task. Choose **Cloud → Save to cloud**. The backup includes every board layer, conversations, document text, board memories, and applet state.
5. Choose **Publish a shareable snapshot** only for content you intend to share. Open its link: the preview is read-only. **Make this workspace yours** restores an independent editable copy, including the conversation. The original remains intact.
6. Return home and use **Open cloud backups** to restore a private backup in the same browser session. Revoke published links from the original board’s Cloud dialog when finished.

## Netlify primitives power core behavior

- **AI Gateway:** real model inference and tool calling behind the board-aware browser agent; provider credentials remain server-side. The existing 16-model catalog remains available. Guest “auto” chooses a small model; account-based auto routing and BYOK behavior retain their original paths.
- **Database:** opaque session ownership, optimistic backup revisions, complete workspace envelopes, immutable published snapshots, revocation, and transactional request counters. Persistence is real PostgreSQL.
- **Blobs:** the optional Python file mirror stores immutable chunks and integrity-checked manifests. Uploaded documents and thumbnails can survive host restarts without changing their existing file references.

## Existing product scope

Canvas drawing, nested folders, rich documents, charts, mind maps, applets, React mini-apps, code sandboxes, memories, provider settings, account sync, live collaboration, sharing roles, newsfeeds, desktop storage, and billing integrations remain in the project. External hosting and provider credentials are needed before claiming every connected integration is live.

This submission adds a work-focused entry experience and Netlify services to the supplied project. It does not present the entire pre-existing codebase as hackathon-created work. The user has confirmed organizer approval of project eligibility.
