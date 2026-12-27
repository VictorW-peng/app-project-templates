"""仅模板维护时对照共享 v1 向量，派生工程不依赖父仓。"""

import json
from pathlib import Path

from tests.integration.test_agent_access import APP, HEADERS, ROOT, bridge, resolve, bearer


def test_shared_agent_vectors():
    vectors = json.loads(
        (Path(__file__).resolve().parents[2] / "standards/agent-access-v1.json").read_text(encoding="utf-8")
    )
    client, store = bridge()
    user = store.users.pop(1)
    store.users[42] = {**user, "id": 42}
    store.links["members"][42] = [2]
    store.links["roles"][2] = [9, 10]
    auth = bearer(client)
    row = next(iter(store.sessions.values()))
    row["session_ref"] = vectors["resolve"][1]["session_ref"]

    def check(path, body, expected, headers=HEADERS):
        response = client.post(ROOT + path, headers=headers, json=body)
        assert [response.status_code, response.json()] == expected

    for path in ("resolve", "decide", "tooling/in-use"):
        body, expected = vectors[path]
        check(path, body, [200, expected], {**HEADERS, **auth} if path == "resolve" else HEADERS)
    assert set(vectors["targets"]) == {"app", "agent", "tool", "reuse"}
    for target, expected in vectors["targets"].values():
        check("decide", {**vectors["decide"][0], "target": target}, [200, expected])
    errors = vectors["errors"]
    assert len(errors) == 6
    check("resolve", resolve(), errors["service_denied"], {})
    check("resolve", resolve(), errors["unauthenticated"])
    check("resolve", {**resolve(), "method": "get"}, errors["invalid_request"], {**HEADERS, **auth})
    check("resolve", resolve(), errors["origin_denied"], {**HEADERS, **auth, "Origin": "null"})
    query = {"app_id": APP, **vectors["resolve"][1]}
    check("decide", {**query, "target": {"kind": "unknown"}}, errors["access_denied"])
    store.fail_action = "agent:decide"
    check("decide", vectors["decide"][0], errors["access_unavailable"])
