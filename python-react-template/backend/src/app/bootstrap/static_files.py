"""Optional SPA static-file hosting for non-Docker deployments."""

from pathlib import Path

from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import FileResponse, Response


class SpaStaticFiles(StaticFiles):
    """Serve frontend assets and fall back to index.html for browser routes."""

    def __init__(
        self,
        *,
        directory: Path,
        protected_prefixes: tuple[str, ...],
    ) -> None:
        super().__init__(directory=directory, html=True)
        self._index_file = directory / "index.html"
        self._protected_prefixes = tuple(
            prefix.strip("/") for prefix in protected_prefixes if prefix.strip("/")
        )

    def _is_protected(self, path: str) -> bool:
        normalized = path.replace("\\", "/").strip("/")
        return any(
            normalized == prefix or normalized.startswith(f"{prefix}/")
            for prefix in self._protected_prefixes
        )

    async def get_response(self, path: str, scope) -> Response:
        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or self._is_protected(path):
                raise
            return FileResponse(self._index_file)
        if response.status_code == 404 and not self._is_protected(path):
            return FileResponse(self._index_file)
        return response
