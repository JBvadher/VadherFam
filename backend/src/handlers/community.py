"""Members talking to the admins: suggestions, messages, reports about a profile; and "like" on a profile."""
from __future__ import annotations

import os

from boto3.dynamodb.conditions import Key

from . import common, directory

KINDS = {"suggestion", "message", "report", "admin_request"}
PER_DAY = 10


def route_send(event: dict, member: dict) -> dict:
    data = common.body_of(event)
    kind = str(data.get("kind", ""))
    text = str(data.get("text", "")).strip()[:1500]
    pid = str(data.get("person_id") or "")
    if kind not in KINDS or not text:
        return common.response(400, {"error": "Please write your message."})
    if pid and pid not in directory.load()["people"]:
        return common.response(404, {"error": "Not found."})
    if kind == "report" and not pid:
        return common.response(400, {"error": "Say which profile you are reporting."})
    if common.hit_limit(f"feedback#{member['phone']}", PER_DAY, 86400):
        return common.response(429, {"error": "You have sent a lot today. Please try again tomorrow."})
    now = common.now_utc().isoformat()
    common.app_table().put_item(Item={
        "pk": "feedback", "sk": f"{now}#{os.urandom(3).hex()}", "kind": kind, "text": text, "person_id": pid,
        "phone": member["phone"], "status": "open",
    })
    common.audit(member["phone"], f"sent_{kind}", pid or "-")
    return common.response(200, {"ok": True})


def route_list(event: dict, admin: dict) -> dict:
    t = common.app_table()
    items, kwargs = [], {"KeyConditionExpression": Key("pk").eq("feedback"), "ScanIndexForward": False}
    while len(items) < 300:
        res = t.query(**kwargs)
        items += res.get("Items", [])
        if "LastEvaluatedKey" not in res:
            break
        kwargs["ExclusiveStartKey"] = res["LastEvaluatedKey"]
    d = directory.load()
    out = []
    for it in items[:300]:
        p = d["people"].get(it.get("person_id") or "")
        out.append({"id": it["sk"], "at": it["sk"].split("#")[0], "kind": it.get("kind"), "text": it.get("text"),
                    "phone": it.get("phone"), "person_id": it.get("person_id") or None,
                    "person_name": (p or {}).get("full_name"), "status": it.get("status"),
                    "closed_by": it.get("closed_by")})
    return common.response(200, {"items": out})


def route_close(event: dict, admin: dict) -> dict:
    sk = str(common.body_of(event).get("id", ""))[:80]
    try:
        common.app_table().update_item(
            Key={"pk": "feedback", "sk": sk}, ConditionExpression="attribute_exists(pk)",
            UpdateExpression="SET #s = :d, closed_by = :b, closed_at = :t",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":d": "done", ":b": admin["phone"], ":t": common.now_utc().isoformat()})
    except Exception:  # noqa: BLE001
        return common.response(404, {"error": "Not found."})
    common.audit(admin["phone"], "feedback_done", sk)
    return common.response(200, {"ok": True})


# --- likes ---------------------------------------------------------------------------------------

def likes_of(pid: str, phone: str) -> dict:
    t = common.app_table()
    count = t.query(KeyConditionExpression=Key("pk").eq(f"like#{pid}"), Select="COUNT").get("Count", 0)
    mine = bool(t.get_item(Key={"pk": f"like#{pid}", "sk": phone}).get("Item"))
    return {"count": count, "mine": mine}


def route_like(event: dict, member: dict) -> dict:
    pid = str(common.body_of(event).get("person_id") or "")
    if pid not in directory.load()["people"]:
        return common.response(404, {"error": "Not found."})
    t = common.app_table()
    key = {"pk": f"like#{pid}", "sk": member["phone"]}
    if t.get_item(Key=key).get("Item"):
        t.delete_item(Key=key)
    else:
        t.put_item(Item={**key, "at": common.now_utc().isoformat()})
        common.audit(member["phone"], "like", pid)
    return common.response(200, likes_of(pid, member["phone"]))
