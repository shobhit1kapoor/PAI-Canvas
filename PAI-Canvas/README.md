# PAI Canvas

PAI Canvas is an open-source, self-hostable workspace built around an infinite canvas. Bring notes, documents, mini-apps, and an AI assistant together on one board. The assistant can read the board context and add its results as editable canvas content.

## Netlify Unwrapped · Week 2

**Turn a messy project brief into an editable workspace, a plan, and interactive work tools.**

The hackathon additions preserve the original canvas, applets, React mini-apps, document tools, model/provider settings, account sync, collaboration, newsfeeds, and desktop client. Netlify AI Gateway powers guest AI, Netlify Database stores complete private backups and public snapshots, and Netlify Blobs provides optional durable storage for Python-service uploads.

[Open the deployed workspace](https://pai-canvas-unwrapped-2026.netlify.app) · [Judge walkthrough](docs/hackathon/judge-guide.md) · [Deployment and verification](docs/hackathon/deployment.md)

Deployment status: the Netlify guest workspace is live and verified. The complete Python stack passes real local integration checks; external Python hosting and Qdrant Cloud account setup remain pending. Features requiring optional third-party integrations retain their existing configuration paths.

## What you can do

- Build large boards with notes, shapes, links, images, and nested folders.
- Ask the board-aware assistant to research, organize, and create content on the canvas.
- Create interactive React mini-apps and keep them alongside your work.
- Write rich text, code, and math, and attach documents for search.
- Connect your preferred model provider and use your own API keys.
- Collaborate on boards in real time or self-host the application.

## Run with Docker

Docker Compose is the quickest way to run PAI Canvas. From the project directory:

```bash
cp .env.sample .env
```

Add at least one model key to `.env` (`OPENAI_API_KEY` or `OPENROUTER_API_KEY`). Add `LINKUP_API_KEY` if you want web search, then start the services:

```bash
make pull
make run
```

The web app and API are configured through `.env.sample`. Review the Compose files in `build/` for ports and deployment settings. To stop the stack, run `make down`.

## Run from source

The repository contains a FastAPI backend in `backend/` and a React + TypeScript frontend in `webui/`. Install the versions of Python, Node.js, and package managers specified by the project files, copy `.env.sample` to `.env`, and install each app's dependencies using the repository's Makefile and setup documentation.

Useful starting points:

- `make help` — available development and deployment commands
- `backend/` — API, agent, and model integrations
- `webui/` — canvas interface and desktop client
- `docs/` — architecture, features, and operational notes

## Configuration

PAI Canvas supports multiple model providers. Set the API keys for the providers you want to use in `.env`; provider keys are optional except that at least one supported model provider must be configured to use the AI features. Additional optional keys enable web search, image search, authentication email, and code execution. See `.env.sample` for the complete list.

## Project structure

```text
backend/   FastAPI service and agent logic
webui/     React and TypeScript application
build/     Docker Compose and build configuration
docs/      Architecture and feature documentation
```

## Contributing

Bug reports, documentation improvements, and focused code changes are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidance and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for community expectations.

## License

PAI Canvas is distributed under the MIT License. See [LICENSE](./LICENSE).

## Contributor

Shobhit Kapoor
