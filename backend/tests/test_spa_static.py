from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.spa_static import SPAStaticFiles


def test_spa_routes_fall_back_to_index_without_hiding_missing_assets(tmp_path) -> None:
    (tmp_path / "index.html").write_text("WAVE SPA", encoding="utf-8")
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "app.js").write_text("console.log('wave')", encoding="utf-8")

    app = FastAPI()
    app.mount("/", SPAStaticFiles(directory=tmp_path, html=True), name="static")
    client = TestClient(app)

    callback = client.get("/auth/callback?provider=github")
    assert callback.status_code == 200
    assert callback.text == "WAVE SPA"

    asset = client.get("/assets/app.js")
    assert asset.status_code == 200
    assert "console.log" in asset.text

    missing_asset = client.get("/assets/missing.js")
    assert missing_asset.status_code == 404
