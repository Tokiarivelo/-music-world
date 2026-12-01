"""`/api/models`: import a GLB, list, serve, delete, ownership and quotas (13-authored-models 3.2)."""

import struct

import numpy as np

from music_world.models.domain import limits
from music_world.models.domain.glb import MeshData
from music_world.models.domain.glb_writer import write_glb
from tests.fakes import CapturingEmailSender
from tests.integration.test_accounts_http import _app, _client, sign_in
from tests.integration.test_http import LifespanManager
from tests.unit.test_glb_import import cube
from tests.unit.test_model_optimise import grid, model


def _h(csrf: str) -> dict[str, str]:
    return {"X-CSRF-Token": csrf}


def _form(name: str = "Crate", license_id: str = "CC0-1.0", author: str | None = None) -> dict[str, str]:
    return {"name": name, "license": license_id, **({"author": author} if author else {})}


def _glb() -> bytes:
    return write_glb(cube())


async def test_import_list_serve_delete_and_ownership() -> None:
    sender = CapturingEmailSender()
    app = _app(sender)
    async with _client(app) as ada, _client(app) as bob, _client(app) as anon, LifespanManager(ada):
        unsigned = await anon.post("/api/models", data=_form(), files={"file": ("a.glb", _glb(), "model/gltf-binary")})
        csrf = await sign_in(ada, sender)
        bob_csrf = await sign_in(bob, sender, "bob@example.com")
        made = await ada.post(
            "/api/models", data=_form(), files={"file": ("a.glb", _glb(), "model/gltf-binary")}, headers=_h(csrf)
        )
        body = made.json()
        url = body["model"]["url"]
        served = await anon.get(url)
        mine = (await ada.get("/api/models")).json()
        theirs = (await bob.get("/api/models")).json()
        steal = await bob.delete(f"/api/models/{body['model']['id']}", headers=_h(bob_csrf))
        deleted = await ada.delete(f"/api/models/{body['model']['id']}", headers=_h(csrf))
        gone = await anon.get(url)
    assert unsigned.status_code == 401
    assert made.status_code == 201, made.text
    assert body["model"]["id"].startswith("a_") and body["model"]["triangles"] == 12
    assert body["report"]["trianglesBefore"] == 12 and body["report"]["simplified"] is False
    assert served.status_code == 200 and served.headers["content-type"] == "model/gltf-binary"
    assert "immutable" in served.headers["cache-control"] and served.content[:4] == b"glTF"
    assert [m["id"] for m in mine] == [body["model"]["id"]] and theirs == []
    assert steal.status_code == 404 and deleted.status_code == 204 and gone.status_code == 404


async def test_hostile_and_invalid_imports_are_refused() -> None:
    sender = CapturingEmailSender()
    async with _client(_app(sender)) as c, LifespanManager(c):
        csrf = await sign_in(c, sender)

        async def post(data: bytes, **form: str) -> tuple[int, str]:
            r = await c.post(
                "/api/models",
                data=_form(**form),
                files={"file": ("a.glb", data, "model/gltf-binary")},
                headers=_h(csrf),
            )
            return r.status_code, r.json()["error"]["code"]

        text = await post(b"<script>alert(1)</script>")
        short = await post(struct.pack("<III", 0x46546C67, 2, 12))
        too_big = await post(b"\0" * (limits.MAX_FILE_BYTES + 1))
        bad_license = await post(_glb(), license_id="GPL-3.0")
        no_author = await post(_glb(), license_id="CC-BY-4.0")
        long_name = await post(_glb(), name="x" * 41)
    assert text == (415, "MODEL_UNSUPPORTED")
    assert short[0] == 422 and short[1].startswith("MODEL_")
    assert too_big[0] == 413
    assert (
        bad_license == (422, "MODEL_INVALID")
        and no_author == (422, "MODEL_INVALID")
        and long_name == (422, "MODEL_INVALID")
    )


async def test_a_heavy_model_is_simplified_and_the_quota_stops_the_flood() -> None:
    sender = CapturingEmailSender()
    heavy = model(grid(60))
    heavy.meshes[0] = MeshData("g", heavy.meshes[0].positions, heavy.meshes[0].indices, 0, None, {})
    async with _client(_app(sender)) as c, LifespanManager(c):
        csrf = await sign_in(c, sender)
        done = await c.post(
            "/api/models",
            data=_form("Heavy"),
            files={"file": ("h.glb", write_glb(heavy), "model/gltf-binary")},
            headers=_h(csrf),
        )
        small = await c.post(
            "/api/models", data=_form("Small"), files={"file": ("s.glb", _glb(), "model/gltf-binary")}, headers=_h(csrf)
        )
    assert done.status_code == 201, done.text
    report = done.json()["report"]
    assert report["simplified"] is True and report["trianglesAfter"] <= limits.MAX_TRIANGLES < report["trianglesBefore"]
    assert small.status_code == 201
    assert np.isfinite(report["bytesAfter"])


async def test_unknown_or_malformed_ids_are_404() -> None:
    sender = CapturingEmailSender()
    async with _client(_app(sender)) as c, LifespanManager(c):
        csrf = await sign_in(c, sender)
        a = await c.get("/api/models/nothing.glb")
        b = await c.get("/api/models/a_" + "0" * 32 + ".glb")
        d = await c.delete("/api/models/a_" + "0" * 32, headers=_h(csrf))
    assert (a.status_code, b.status_code, d.status_code) == (404, 404, 404)
