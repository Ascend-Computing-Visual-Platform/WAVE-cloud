from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from app.auth_utils import decode_media_token

router = APIRouter()


@router.get("/dataset-image")
def dataset_image(tk: str = Query(...)) -> FileResponse:
    sk = decode_media_token(tk)
    if not sk:
        raise HTTPException(status_code=401, detail="无效或过期令牌")
    from app.storage_local import local_path_for_key

    path = local_path_for_key(sk)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="文件不存在")
    return FileResponse(path)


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
