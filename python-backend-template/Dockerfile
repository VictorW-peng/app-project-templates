FROM python:3.13-slim AS builder
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.9.26 /uv /usr/local/bin/uv
ENV UV_NO_PYTHON_DOWNLOADS=1
COPY pyproject.toml uv.lock ./
COPY scripts/check_dependency_lock.py scripts/
RUN python scripts/check_dependency_lock.py && uv lock --check --offline && \
    uv sync --frozen --no-dev --no-install-project

FROM python:3.13-slim AS base
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONPATH=/app/src PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001:10001
COPY startup.json ./
ENV APP_CONTAINER=1 SERVER_HOST=0.0.0.0 SERVER_PORT=15012
COPY --from=builder /app/.venv /app/.venv
COPY scripts/check_config.py scripts/
COPY src/ src/
EXPOSE 15012
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import http.client as h; c=h.HTTPConnection('127.0.0.1',15012,timeout=3); c.request('GET','/health/readiness'); exit(c.getresponse().status!=200)"]

FROM base AS development
ENV APP_ENV=local
COPY deploy/development/container.sh scripts/
CMD ["sh", "scripts/container.sh", "/app/.venv"]

FROM base AS runtime
ENV APP_ENV=production
COPY scripts/start.sh scripts/
CMD ["sh", "scripts/start.sh", "/app/.venv"]
