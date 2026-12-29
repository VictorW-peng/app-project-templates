"""Composition root. Only local mode registers the replaceable reference API."""

import logging

from fastapi import FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from service_app.config import Settings

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    local = settings.env == "local"
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url="/docs" if local else None,
        redoc_url=None,
        openapi_url="/openapi.json" if local else None,
    )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Avoid returning submitted values or validator internals.
        return JSONResponse(status_code=422, content={"errorCode": "INVALID_REQUEST"})

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"errorCode": "NOT_FOUND" if exc.status_code == 404 else "HTTP_ERROR"},
            headers=exc.headers,
        )

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        # Exception messages and query strings may contain credentials.
        logger.error("Unhandled request failure: %s", type(exc).__name__)
        return JSONResponse(status_code=500, content={"errorCode": "INTERNAL_ERROR"})

    @app.get("/health", tags=["operations"])
    def health(response: Response) -> dict[str, str]:
        if settings.env != "production":
            response.headers.update({
                "X-App-Project": settings.project_id,
                "X-App-Env": settings.env,
                "X-App-Service": "python-service",
            })
        return {"status": "UP"}

    if local:

        @app.get("/api/example/greeting", tags=["local-reference"])
        def greeting(name: str = Query(min_length=1, max_length=80)) -> dict[str, str]:
            return {"message": f"Hello, {name}"}

    return app
