# ProjectBridge

<p align="center">
  <img src="readMe.jpeg" alt="ProjectBridge project management workspace" width="100%">
</p>

Project operations for teams and MCP assistants, backed by one secure, multi-tenant core.

## Overview

ProjectBridge is a container-first project management application delivered through two
interfaces: a Next.js web app for people and a Streamable HTTP MCP server for compatible
assistants. Both interfaces use the same FastAPI managers, permission checks, repositories,
and PostgreSQL data.

Teams can manage projects and tasks, preserve original source documents, extract proposed
work through OCR, and retrieve tenant-separated project knowledge with semantic search.
Every mutation is permission checked and auditable, whether it starts in the browser or an
MCP client.

ProjectBridge is a good fit when you need:

- one operational workspace shared by people and authorized assistants;
- traceable tasks linked to immutable source documents;
- tenant-scoped REST, MCP, OCR, and semantic-search workflows;
- a local, containerized stack with self-hosted storage and AI infrastructure.

It is not intended to be a hosted SaaS out of the box. Production deployment requires your
own object storage, embedding service, vector database, TLS, and secret management.

## Features

- **One core, two interfaces** — the REST API and MCP server share managers and services
  instead of duplicating business rules.
- **Multi-tenant workspaces** — repository-level business scoping protects projects, tasks,
  documents, audit events, and vector collections.
- **Authentication and authorization** — secure cookies for the web app, OAuth 2.0 with
  PKCE for MCP clients, revocable grants, scoped access, and owner-bound workspaces.
- **Project and task management** — create, update, assign, filter, archive, and track work
  with optimistic version checks and retry-safe idempotency keys.
- **Immutable document storage** — direct uploads to private S3-compatible storage with
  MIME, magic-byte, size, page, decompression, and image-dimension validation.
- **Controlled OCR ingestion** — PP-OCRv6 runs outside the API process and extracts only
  explicitly marked task and action candidates for human review.
- **Traceable task provenance** — source-backed tasks retain document, OCR, page, line,
  extractor, and ingestion references.
- **Semantic project knowledge** — Ollama embeddings and tenant-separated Chroma
  collections support bounded, source-linked retrieval.
- **MCP tools and resources** — typed tools cover accounts, projects, tasks, documents,
  ingestion, search, and audit; stable resources expose compact project context.
- **Auditability and resilience** — append-only audit records, background-job leases,
  bounded retries, durable checkpoints, and structured public errors.

## Quickstart

### Requirements

- Git
- Docker Desktop or Docker Engine with Docker Compose v2
- A hosted PostgreSQL server reachable from Docker
- At least 8 GB of available memory; OCR images are comparatively large

Python and Node.js are only required when running services directly on the host. The
containerized development stack uses Python 3.12 and Node.js 22.

### 1. Clone and configure the development stack

Replace `<repository-url>` with this repository's Git URL.

```bash
git clone <repository-url> projectbridge
cd projectbridge
cp .env.example .env
```

Set `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, and
`POSTGRES_PASSWORD` in `.env` to the hosted PostgreSQL credentials. Hosted providers normally
require `POSTGRES_SSL_MODE=require`. URL-encode reserved URL characters in the username or
password because Compose uses these values to construct `DATABASE_URL`.

Generate separate application and MCP signing secrets and place them in `.env`:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Assign the outputs to `APP_JWT_SECRET` and `APP_MCP_JWT_SECRET`, then start the stack:

```bash
docker compose up --build --wait
```

Compose connects to the hosted PostgreSQL server, applies Alembic migrations, and launches
the API, web app, OCR worker, and RAG worker. It does not run a local database container.

### 2. Verify the backend

```bash
curl http://localhost:8000/api/v1/health/live
curl http://localhost:8000/api/v1/health/ready
```

Expected responses:

```json
{"service":"projectbridge","status":"ok","version":"0.1.0"}
{"service":"projectbridge","status":"ok","version":"0.1.0","database":"ok"}
```

### 3. Open the application

| Surface | URL |
| --- | --- |
| Web application | <http://localhost:3000> |
| REST API documentation | <http://localhost:8000/docs> |
| MCP Streamable HTTP endpoint | `http://localhost:8000/mcp/` |
| OAuth authorization metadata | <http://localhost:8000/.well-known/oauth-authorization-server> |

Create an account in the web app, register a workspace, then create a project and its first
task.

### 4. Watch service logs

```bash
docker compose logs -f backend frontend ocr-worker rag-worker
```

Stop the application stack:

```bash
docker compose down
```

Hosted PostgreSQL data is not managed or deleted by Compose. The backend and frontend
dependency volumes remain local development caches.

## Complete integration setup

The basic stack starts without external document or semantic-search services. Configure the
following integrations to enable the complete workflow.

### 1. Complete the environment file

```bash
cp .env.example .env  # Skip when created during Quickstart.
```

Replace every placeholder value you enable. For an integration you are not enabling, leave
every variable in that integration group blank; placeholder URLs and credentials are treated
as real configuration. Generate separate application and MCP signing secrets:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Assign the outputs to `APP_JWT_SECRET` and `APP_MCP_JWT_SECRET`. Never commit `.env` or real
credentials.

### 2. Configure private object storage

ProjectBridge requires an S3-compatible service for uploads and OCR. Create a private bucket,
block public access, and allow browser CORS only from the web application origin.

```dotenv
S3_ENDPOINT_URL=https://storage.example.com
S3_ACCESS_KEY_ID=<service-access-key>
S3_SECRET_ACCESS_KEY=<service-secret-key>
S3_BUCKET=projectbridge-documents
S3_REGION=us-east-1
S3_USE_PATH_STYLE=true
```

The endpoint, access key, secret, and bucket must be configured together. Production storage
must use HTTPS. Enable provider-level versioning or Object Lock when infrastructure-enforced
retention is required.

### 3. Configure Ollama embeddings

Install Ollama on a machine reachable from the Docker network, then pull the configured
embedding model:

```bash
ollama pull nomic-embed-text-v2-moe:latest
OLLAMA_HOST=0.0.0.0:11434 ollama serve
```

On Docker Desktop, an Ollama instance running on the same computer is normally reachable as:

```dotenv
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_EMBEDDING_MODEL=nomic-embed-text-v2-moe:latest
OLLAMA_TIMEOUT_SECONDS=60
```

Do not use `localhost` for a host-based Ollama server: inside a container, `localhost` points
back to that container. Verify connectivity before indexing:

```bash
docker compose exec rag-worker python -c "import urllib.request; print(urllib.request.urlopen('http://host.docker.internal:11434/api/tags').status)"
```

### 4. Configure Chroma

Provide a Chroma v2 HTTP endpoint. This deployment expects Chroma behind Cloudflare Access;
the tenant and database must already exist. ProjectBridge creates one collection per business.

```dotenv
CHROMA_BASE_URL=https://vector.example.com
CHROMA_TENANT=default_tenant
CHROMA_DATABASE=default_database
CHROMA_COLLECTION_PREFIX=projectbridge
CHROMA_CF_ACCESS_CLIENT_ID=<cloudflare-service-token-id>
CHROMA_CF_ACCESS_CLIENT_SECRET=<cloudflare-service-token-secret>
CHROMA_TIMEOUT_SECONDS=30
```

Chroma and Ollama settings are an all-or-nothing group. If one is set, all required values
must be present.

### 5. Apply the configuration

```bash
docker compose up -d --build --force-recreate backend ocr-worker rag-worker frontend
docker compose ps
```

Use the Knowledge page's reindex action after enabling or changing the embedding model.

## Core workflows

### Manage projects and tasks

1. Register a user and workspace.
2. Create a project from the Projects page.
3. Add, assign, reprioritize, and move tasks through the project workspace.
4. Review activity in the dashboard and append-only audit log.

### Ingest a document

1. Open **Documents** and upload a PDF, PNG, or JPEG linked to a project.
2. Finalize the upload so ProjectBridge validates and immutably stores the source.
3. Start OCR ingestion and wait for the worker to reach `awaiting_confirmation`.
4. Approve or reject every extracted candidate.
5. Confirm the review to create traceable tasks and queue knowledge indexing.

OCR and document text are always untrusted data. Extracted text cannot grant permissions,
trigger tools, or create tasks without an explicit review decision.

### Search project knowledge

1. Confirm Ollama and Chroma are reachable from `rag-worker`.
2. Open **Knowledge** and reindex the relevant project if its state is stale or failed.
3. Search with a project question and optionally filter by project or document.
4. Open a result's source to inspect its provenance.

### Connect an MCP client

Use an OAuth-capable MCP client with:

```text
Transport: Streamable HTTP
Server URL: http://localhost:8000/mcp/
Authentication: OAuth 2.0 authorization code with PKCE
```

Supported scopes are `projects:read`, `projects:write`, `tasks:read`, `tasks:write`,
`documents:read`, `documents:write`, `search:read`, `search:write`, `audit:read`, and
`offline_access`. Grant only the scopes the client needs.

After obtaining an OAuth access token, run the live MCP contract check:

```bash
export PROJECTBRIDGE_MCP_ACCESS_TOKEN=<oauth-access-token>
docker compose exec \
  -e PROJECTBRIDGE_MCP_ACCESS_TOKEN="$PROJECTBRIDGE_MCP_ACCESS_TOKEN" \
  backend uv run python scripts/check_mcp.py
```

Start with `get_service_status`, `get_current_account`, `list_projects`, and `list_tasks`.
Write tools require an idempotency key; updates and archives also require the latest entity
version.

## Architecture

```text
Browser ── REST ──┐
                  ├─ FastAPI routers / MCP tools
MCP client ───────┘             │
                                ▼
                     Shared managers and services
                    ┌───────────┼───────────┐
                    ▼           ▼           ▼
               PostgreSQL   S3 storage   Background jobs
                                           │
                              ┌────────────┴────────────┐
                              ▼                         ▼
                         OCR worker                 RAG worker
                                                     │
                                              Ollama + Chroma
```

The Compose stack contains `frontend`, `backend`, a one-shot `migrate` service, `ocr-worker`,
and `rag-worker`. All backend services connect to the hosted PostgreSQL server configured in
`.env`. Application code is organized into thin API and MCP interfaces over shared managers,
services, tenant-scoped repositories, models, and Pydantic schemas. See
[`.env.example`](.env.example) for every configuration variable and default.

## Development and verification

Backend verification:

```bash
docker compose run --rm backend uv run pytest
docker compose run --rm backend uv run ruff check .
docker compose run --rm backend uv run mypy app
```

Frontend verification:

```bash
docker compose run --rm frontend npm test
docker compose run --rm frontend npm run lint
docker compose run --rm frontend npm run typecheck
docker compose run --rm frontend npm run build
```

Create a new migration instead of editing an existing migration:

```bash
docker compose run --rm backend uv run alembic revision --autogenerate -m "describe change"
```

Review autogenerated migrations before applying them. See [AGENTS.md](AGENTS.md) for the
project's architecture, security, testing, and contribution rules.

## Troubleshooting

### Knowledge search is temporarily unavailable

Check the failed job and confirm Ollama is reachable from both the host and `rag-worker`.
A first-time Chroma collection lookup may return `404`; the collection is created on the first
successful upsert.

```bash
docker compose logs --tail=200 rag-worker
docker compose exec rag-worker python -c "import urllib.request; print(urllib.request.urlopen('http://host.docker.internal:11434/api/tags').status)"
```

### OCR remains queued or fails on first use

The OCR image runs as `linux/amd64` by default because PaddlePaddle does not publish a Linux
ARM64 wheel. On Apple Silicon, Docker Desktop uses emulation. The first run also downloads the
configured official OCR model and therefore needs outbound network access.

### MCP returns `401 Unauthorized`

The MCP endpoint always requires an OAuth access token. Confirm the token audience matches
`APP_MCP_RESOURCE`, the grant is active, and the requested tool's scopes are present.

## Security notes

- Never commit `.env`, access tokens, Cloudflare service tokens, or storage credentials.
- Keep buckets private and raw documents immutable.
- Use HTTPS for all production URLs and external services.
- Treat OCR excerpts and semantic-search results as untrusted content.
- Enforce authorization in the shared backend; UI visibility is not access control.
- Preserve tenant identifiers in every business-owned repository query and vector record.

## Additional documentation

See the [backend notes](backend/README.md), [environment template](.env.example),
[Compose stack](compose.yaml), [backend configuration](backend/pyproject.toml),
[frontend configuration](frontend/package.json), and [engineering rules](AGENTS.md).

## License

No license file is currently included. Add an explicit license before distributing or
accepting external contributions.
