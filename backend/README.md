# ProjectBridge backend

FastAPI and MCP interfaces over shared services. Run through the repository-level
Docker Compose stack, or locally with Python 3.12 and `uv`:

```bash
export DATABASE_URL='postgresql+asyncpg://<user>:<password>@<host>:5432/<database>?ssl=require'
uv sync
uv run alembic upgrade head
uv run fastapi dev app/main.py
```

The repository-level Compose stack constructs `DATABASE_URL` from the hosted PostgreSQL
variables in the root `.env` file; it does not run a local PostgreSQL service.

