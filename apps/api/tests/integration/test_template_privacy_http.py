"""A template is private to its creator until the creator publishes it (cross-user, over HTTP).

Read paths covered: `GET /api/templates` (gallery), `/mine`, `/{id}`, `/{id}/thumbnail`, `/{id}/reports`, the moderation
queue, and `/{id}` again after publication. The player's `?template=<store id>` path is `GET /{id}`.

Imported models (`/api/models/{file}.glb`) are served without a session on purpose: a published template references
them and its viewers have to load them. The protection is the id: `a_` + 32 random hex characters
(`secrets.token_hex(16)`, 128 bits, never sequential), and `GET /api/models` lists only the caller's own.
The test pins both properties.
"""

import re
from typing import Any

from httpx import AsyncClient

from tests.integration.test_accounts_http import _app, _client, sign_in
from tests.integration.test_http import LifespanManager
from tests.integration.test_models_http import _form, _glb
from tests.integration.test_templates_http import _create, _h
from tests.unit.templates.helpers import png, template


def _map_template() -> dict[str, Any]:
    """A map-like template: objects placed by hand on `layout.placed`."""
    doc = template(name="Ada Map")
    doc["layout"] = {
        "placed": [
            {"id": "p_1", "kind": "building", "x": 3, "z": -4, "yaw": 30},
            {"id": "p_2", "kind": "crystal", "x": -6, "z": 2},
        ],
        "seed": 42,
    }
    return doc


async def _post(c: AsyncClient, csrf: str, doc: dict[str, Any], publish: bool = False) -> dict[str, Any]:
    r = await c.post("/api/templates", json={"template": doc, "publish": publish}, headers=_h(csrf))
    assert r.status_code == 201, r.text
    return r.json()  # type: ignore[no-any-return]


def _ids(page: dict[str, Any]) -> list[str]:
    return [t["id"] for t in page["items"]]


async def test_a_draft_is_invisible_to_everyone_but_its_owner_until_published() -> None:
    app = _app(moderator_emails="mod@example.com")
    async with (
        _client(app) as ada,
        _client(app) as bob,
        _client(app) as anon,
        _client(app) as mod,
        LifespanManager(ada),
    ):
        csrf = await sign_in(ada)
        bob_csrf = await sign_in(bob, "bob@example.com")
        await sign_in(mod, "mod@example.com")
        draft = await _create(ada, csrf, name="Ada Draft")
        map_draft = await _post(ada, csrf, _map_template())
        assert draft["status"] == map_draft["status"] == "draft"
        assert map_draft["template"]["layout"]["placed"][0]["id"] == "p_1"
        for item in (draft, map_draft):
            up = await ada.put(
                f"/api/templates/{item['id']}/thumbnail",
                files={"image": ("t.png", png(), "image/png")},
                headers=_h(csrf),
            )
            assert up.status_code == 200, up.text

        for item in (draft, map_draft):
            url = f"/api/templates/{item['id']}"
            for who in (bob, anon, mod):  # a moderator has no read access to a draft either
                got, thumb = await who.get(url), await who.get(f"{url}/thumbnail")
                assert (got.status_code, got.json()["error"]["code"]) == (404, "TEMPLATE_NOT_FOUND")
                assert thumb.status_code == 404
            # write paths answer the same 404 (existence never leaks)
            assert (await bob.post(f"{url}/publish", headers=_h(bob_csrf))).status_code == 404
            assert (await bob.post(f"{url}/reports", json={"reason": "spam"}, headers=_h(bob_csrf))).status_code == 404
            assert (await bob.delete(url, headers=_h(bob_csrf))).status_code == 404
            owner = await ada.get(url)
            owner_thumb = await ada.get(f"{url}/thumbnail")
            assert owner.status_code == 200 and owner.headers["cache-control"] == "private, no-store"
            assert owner_thumb.status_code == 200 and owner_thumb.headers["cache-control"] == "private, no-store"

        for who in (bob, anon, mod):
            assert not {draft["id"], map_draft["id"]} & set(_ids((await who.get("/api/templates")).json()))
        assert (await anon.get("/api/templates/mine")).status_code == 401
        assert (await bob.get("/api/templates/mine")).json()["items"] == []
        assert set(_ids((await ada.get("/api/templates/mine")).json())) == {draft["id"], map_draft["id"]}
        assert (await mod.get("/api/moderation/templates")).json()["items"] == []
        assert (await bob.get("/api/moderation/templates")).status_code == 404

        published = await ada.post(f"/api/templates/{map_draft['id']}/publish", headers=_h(csrf))
        assert published.status_code == 200
        url = f"/api/templates/{map_draft['id']}"
        seen = await bob.get(url)
        assert seen.status_code == 200 and seen.json()["template"]["layout"]["placed"][1]["id"] == "p_2"
        assert (await anon.get(f"{url}/thumbnail")).headers["cache-control"] == "public, max-age=300"
        assert map_draft["id"] in _ids((await anon.get("/api/templates")).json())
        assert map_draft["id"] not in _ids((await bob.get("/api/templates/mine")).json())
        assert (await anon.get(f"/api/templates/{draft['id']}")).status_code == 404  # the other draft stays private


async def test_a_hidden_template_leaves_the_gallery_and_stays_private() -> None:
    app = _app(template_report_hide_threshold=1, moderator_emails="mod@example.com")
    async with (
        _client(app) as ada,
        _client(app) as bob,
        _client(app) as anon,
        _client(app) as mod,
        LifespanManager(ada),
    ):
        csrf = await sign_in(ada)
        bob_csrf = await sign_in(bob, "bob@example.com")
        await sign_in(mod, "mod@example.com")
        created = await _create(ada, csrf, publish=True)
        url = f"/api/templates/{created['id']}"
        await ada.put(f"{url}/thumbnail", files={"image": ("t.png", png(), "image/png")}, headers=_h(csrf))
        assert (await bob.post(f"{url}/reports", json={"reason": "spam"}, headers=_h(bob_csrf))).status_code == 202
        for who in (bob, anon):
            assert (await who.get(url)).status_code == 404
            assert (await who.get(f"{url}/thumbnail")).status_code == 404
            assert created["id"] not in _ids((await who.get("/api/templates")).json())
        owner = await ada.get(url)
        assert owner.json()["status"] == "hidden" and owner.headers["cache-control"] == "private, no-store"
        assert created["id"] in _ids((await ada.get("/api/templates/mine")).json())
        queue = await mod.get("/api/moderation/templates")  # moderators see it in the queue only
        assert [i["template"]["id"] for i in queue.json()["items"]] == [created["id"]]
        assert (await mod.get(url)).status_code == 404


async def test_model_files_are_public_by_an_unguessable_id_and_listed_per_owner() -> None:
    app = _app()
    async with _client(app) as ada, _client(app) as bob, _client(app) as anon, LifespanManager(ada):
        csrf = await sign_in(ada)
        await sign_in(bob, "bob@example.com")
        ids = []
        for name in ("One", "Two"):
            made = await ada.post(
                "/api/models",
                data=_form(name),
                files={"file": ("a.glb", _glb(), "model/gltf-binary")},
                headers=_h(csrf),
            )
            assert made.status_code == 201, made.text
            ids.append(made.json()["model"]["id"])
        assert all(re.fullmatch(r"a_[0-9a-f]{32}", i) for i in ids) and ids[0][2:] != ids[1][2:]
        assert int(ids[0][2:], 16) - int(ids[1][2:], 16) not in (1, -1)  # not sequential
        assert (await anon.get(f"/api/models/{ids[0]}.glb")).status_code == 200  # published templates need it
        assert (await anon.get("/api/models/a_" + "0" * 32 + ".glb")).status_code == 404
        assert (await anon.get("/api/models/a_1.glb")).status_code == 404
        assert (await anon.get("/api/models")).status_code == 401
        assert (await bob.get("/api/models")).json() == []
        assert {m["id"] for m in (await ada.get("/api/models")).json()} == set(ids)
