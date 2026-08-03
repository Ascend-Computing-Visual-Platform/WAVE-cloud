from pathlib import PurePosixPath

from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.types import Scope


class SPAStaticFiles(StaticFiles):
    """Serve React routes from index.html without hiding missing assets."""

    @staticmethod
    def _is_frontend_route(path: str) -> bool:
        return not PurePosixPath(path).suffix

    @staticmethod
    def _apply_cache_policy(response: Response, path: str) -> Response:
        normalized = path.lstrip("/")
        if normalized == "index.html":
            response.headers["Cache-Control"] = "no-cache"
        elif normalized.startswith("assets/"):
            response.headers["Cache-Control"] = (
                "public, max-age=31536000, immutable"
            )
        return response

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            response = await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404 or not self._is_frontend_route(path):
                raise
        else:
            if response.status_code != 404 or not self._is_frontend_route(path):
                return self._apply_cache_policy(response, path)
        response = await super().get_response("index.html", scope)
        return self._apply_cache_policy(response, "index.html")
