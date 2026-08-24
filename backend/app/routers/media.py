from __future__ import annotations

import httpx
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, Response

from app.auth_utils import decode_media_token
from app.services import obs as obs_service

router = APIRouter()


@router.get("/dataset-image")
def dataset_image(tk: str = Query(...)) -> Response:
    sk = decode_media_token(tk)
    if not sk:
        raise HTTPException(status_code=401, detail="无效或过期令牌")
    from app.storage_local import local_path_for_key

    path = local_path_for_key(sk)
    if path.is_file():
        return FileResponse(path)
    try:
        url = obs_service.presign_get_url(sk, 600)
        if not url:
            raise RuntimeError("cloud object URL is unavailable")
        upstream = httpx.get(url, follow_redirects=True, timeout=30.0)
        upstream.raise_for_status()
    except (httpx.HTTPError, RuntimeError) as exc:
        raise HTTPException(status_code=404, detail="文件不存在") from exc
    return Response(
        content=upstream.content,
        media_type=upstream.headers.get("content-type", "application/octet-stream"),
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get("/model-file")
def model_file(tk: str = Query(...)) -> FileResponse:
    sk = decode_media_token(tk)
    if not sk:
        raise HTTPException(status_code=401, detail="无效或过期令牌")
    from app.storage_local import local_path_for_key

    path = local_path_for_key(sk)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(path)
