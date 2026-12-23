FROM python:3.13-slim AS builder
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.9.26 /uv /usr/local/bin/uv
ENV UV_NO_PYTHON_DOWNLOADS=1
COPY pyproject.toml uv.lock uv.toml ./
RUN uv lock --check --offline

FROM builder AS cli-deps
RUN uv sync --frozen --no-dev --no-install-project

FROM builder AS http-deps
RUN uv sync --frozen --no-dev --no-install-project --extra http

FROM python:3.13-slim AS runtime
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONPATH=/app/src PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001:10001
ENV SERVICE_ENV=production

FROM runtime AS cli
COPY --from=cli-deps /app/.venv /app/.venv
COPY src/ src/
CMD ["python", "-m", "service_app", "check-config"]

FROM runtime AS http
ENV SERVICE_HOST=0.0.0.0 SERVICE_PORT=15014
COPY --from=http-deps /app/.venv /app/.venv
COPY src/ src/
EXPOSE 15014
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s --retries=3 \
    CMD ["python", "-c", "import http.client as h; c=h.HTTPConnection('127.0.0.1',15014,timeout=3); c.request('GET','/health'); exit(c.getresponse().status!=200)"]
CMD ["python", "-m", "service_app", "serve"]
