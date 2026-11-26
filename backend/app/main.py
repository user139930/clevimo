"""
Cognify API — v1 skeleton.

Four endpoints, matching the MVP in Appendix A of the initial report:

    POST /goals     one sentence  -> goal, contract, node skeleton
    GET  /today     -> three ordered segments for the learner's local date
    POST /review    -> new stability, difficulty, retrievability, next due
    GET  /library   -> shelves with per-card dust

Scope of this version: the store is in memory, so the API can be run and
demonstrated without a database. Swapping `store.py` for SQLAlchemy against
db/schema.sql is a contained change; every endpoint already speaks in the same
shape the tables use.

Run:
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000
    curl localhost:8000/today
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .core.memory import (
    AGAIN, EASY, GOOD, HARD,
    CardState, damage, dust, next_due_days, retrievability,
    update_difficulty, update_stability,
)
from .core.scheduler import DueCard, NewNode, build_plan, feasibility

app = FastAPI(title="Cognify API", version="1.0.0")

# The PWA is served from a different origin during development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------------------------------------------------------------
# In-memory store (v1). Replace with the PostgreSQL tables in db/schema.sql.
# --------------------------------------------------------------------------

WORDS = [
    ("appointment", "预约；约会", 1), ("reservation", "预订", 1),
    ("equipment", "设备", 1), ("argument", "争论；论点", 1),
    ("treatment", "治疗；对待", 1), ("schedule", "日程表", 1),
    ("receipt", "收据", 1), ("luggage", "行李", 1),
    ("neighbour", "邻居", 1), ("weather", "天气", 1),
    ("hypothesis", "假设", 2), ("evidence", "证据", 2),
    ("analysis", "分析", 2), ("consequence", "后果", 2),
    ("procedure", "程序；步骤", 2), ("criterion", "标准", 2),
    ("phenomenon", "现象", 2), ("variable", "变量", 2),
    ("framework", "框架", 2), ("significance", "重要性", 2),
    ("negotiation", "谈判", 3), ("deadline", "截止期限", 3),
    ("colleague", "同事", 3), ("revenue", "收入", 3),
    ("proposal", "提案", 3), ("contract", "合同", 3),
    ("budget", "预算", 3), ("strategy", "策略", 3),
    ("objective", "目标", 3), ("resource", "资源", 3),
    ("tendency", "倾向", 4), ("assumption", "假定", 4),
    ("attitude", "态度", 4), ("capacity", "容量；能力", 4),
    ("contrast", "对比", 4), ("emphasis", "强调", 4),
    ("principle", "原则", 4), ("priority", "优先次序", 4),
    ("reputation", "声誉", 4), ("transition", "过渡", 4),
]


class Store:
    def __init__(self) -> None:
        self.goals: Dict[str, dict] = {}
        self.cards: Dict[str, dict] = {}
        self.seen_keys: set[str] = set()
        self.sessions: Dict[tuple, dict] = {}

    def reset(self) -> None:
        self.goals.clear()
        self.cards.clear()
        self.seen_keys.clear()
        self.sessions.clear()


store = Store()


# --------------------------------------------------------------------------
# Schemas
# --------------------------------------------------------------------------

class GoalRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=200)
    scene: str = "daily"
    deadline: Optional[date] = None
    daily_budget: int = Field(15, ge=5, le=60)


class ReviewRequest(BaseModel):
    idempotency_key: str
    card_id: str
    rating: int = Field(..., ge=1, le=4)
    latency_ms: int = Field(..., ge=0)


# --------------------------------------------------------------------------
# POST /goals
# --------------------------------------------------------------------------

@app.post("/goals")
def create_goal(req: GoalRequest):
    """
    v1 stands in for the two model-facing positions: the goal parser and the
    curriculum compiler. Both are replaced later by LLM calls with schema
    validation and a template fallback; the response shape does not change.
    """
    deadline = req.deadline or (date.today() + timedelta(days=84))
    days_left = max(1, (deadline - date.today()).days)

    target = max(50, int(days_left / 7 * 50))
    check = feasibility(target, 1.6, days_left, req.daily_budget, 0.8)

    goal_id = f"g{len(store.goals) + 1}"
    store.goals[goal_id] = {
        "id": goal_id, "text": req.text, "status": "draft",
        "deadline": deadline, "daily_budget": req.daily_budget,
    }

    skeleton = []
    for idx, (word, meaning, chapter) in enumerate(WORDS):
        card_id = f"c{idx}"
        store.cards[card_id] = {
            "id": card_id, "goal_id": goal_id, "chapter": chapter,
            "front": word, "back": meaning, "item_type": "recognition",
            "stability": 0.0, "difficulty": 5.0, "last_review": None,
            "due": None, "seen": False, "reps": 0, "lapses": 0,
        }
        skeleton.append({
            "node_id": card_id, "chapter": chapter, "title": word,
            "order_idx": idx, "est_min": 1, "source_grade": "A",
        })

    return {
        "goal_id": goal_id,
        "contract": {
            "outcome": f"{req.text} — {target} items by {deadline.isoformat()}",
            "milestones": [
                {"week": max(1, days_left // 21), "target": int(target * 0.33)},
                {"week": max(2, days_left // 14), "target": int(target * 0.66)},
                {"week": max(3, days_left // 7), "target": target},
            ],
            "daily_budget": req.daily_budget,
        },
        "feasibility": check,
        "skeleton": skeleton,
    }


# --------------------------------------------------------------------------
# GET /today
# --------------------------------------------------------------------------

@app.get("/today")
def today(x_local_date: str = Header(default="", alias="X-Local-Date")):
    local = date.fromisoformat(x_local_date) if x_local_date else date.today()

    due: List[DueCard] = []
    unseen: List[NewNode] = []
    for card in store.cards.values():
        if not card["seen"]:
            unseen.append(NewNode(card["id"], card["chapter"],
                                  int(card["id"][1:]), est_min=1))
            continue
        if card["due"] and card["due"] <= local:
            elapsed = (local - card["last_review"]).days
            due.append(DueCard(card["id"], card["id"], card["chapter"],
                               card["stability"], elapsed))

    budget = next(iter(store.goals.values()), {}).get("daily_budget", 15)
    plan = build_plan(due, unseen, budget_min=budget, mode="standard")

    return {
        "date": local.isoformat(),
        "has_goal": bool(store.goals),
        "budget_min": budget,
        "segments": [
            {
                "kind": "new",
                "minutes": round(sum(i.seconds for i in plan.new_items) / 60, 1),
                "items": [
                    # In v1 a node and its card share one id, so a new item is
                    # addressable by /review straight away.
                    {"card_id": i.node_id, "node_id": i.node_id,
                     "front": store.cards[i.node_id]["front"],
                     "back": store.cards[i.node_id]["back"]}
                    for i in plan.new_items
                ],
            },
            {
                "kind": "review",
                "minutes": round(sum(i.seconds for i in plan.review_items) / 60, 1),
                "items": [
                    {"card_id": i.card_id,
                     "front": store.cards[i.card_id]["front"],
                     "back": store.cards[i.card_id]["back"],
                     "due_days": (local - store.cards[i.card_id]["last_review"]).days}
                    for i in plan.review_items
                ],
            },
            {"kind": "practice", "minutes": 6, "items": []},
        ],
        "due_total": len(due),
        "deferred": plan.deferred_nodes,
    }


# --------------------------------------------------------------------------
# POST /review
# --------------------------------------------------------------------------

@app.post("/review")
def review(req: ReviewRequest, x_local_date: str = Header(default="", alias="X-Local-Date")):
    """
    Idempotent: the same key twice returns the same answer without writing.
    This is the guarantee the reliability section of the report makes, and the
    one that a flaky mobile network would otherwise break.
    """
    if req.idempotency_key in store.seen_keys:
        card = store.cards.get(req.card_id)
        if not card:
            raise HTTPException(404, "card not found")
        return _review_payload(card, date.fromisoformat(x_local_date) if x_local_date else date.today(),
                               replayed=True)

    card = store.cards.get(req.card_id)
    if not card:
        raise HTTPException(404, "card not found")

    local = date.fromisoformat(x_local_date) if x_local_date else date.today()
    elapsed = (local - card["last_review"]).days if card["last_review"] else 0
    max_hp = 40

    if not card["seen"]:
        card["seen"] = True
        card["stability"] = 1.0

    old_stability = card["stability"]
    card["stability"] = update_stability(
        card["stability"], card["difficulty"], req.rating, req.latency_ms, elapsed)
    card["difficulty"] = update_difficulty(card["difficulty"], req.rating)
    if req.rating == AGAIN:
        card["lapses"] += 1
    card["reps"] += 1
    card["last_review"] = local
    card["due"] = local + timedelta(days=next_due_days(card["stability"]))
    store.seen_keys.add(req.idempotency_key)

    payload = _review_payload(card, local, replayed=False)
    payload["stability_before"] = round(old_stability, 2)
    payload["damage"] = damage(card["item_type"], req.latency_ms,
                               old_stability or 1.0, elapsed, combo=0, max_hp=max_hp)
    return payload


def _review_payload(card: dict, local: date, replayed: bool) -> dict:
    elapsed = (local - card["last_review"]).days
    return {
        "card_id": card["id"],
        "stability": round(card["stability"], 2),
        "difficulty": round(card["difficulty"], 2),
        "retrievability": round(retrievability(card["stability"], 0), 3),
        "dust": round(dust(card["stability"], 0), 3),
        "due_at": card["due"].isoformat(),
        "replayed": replayed,
    }


# --------------------------------------------------------------------------
# GET /library
# --------------------------------------------------------------------------

@app.get("/library")
def library(x_local_date: str = Header(default="", alias="X-Local-Date")):
    local = date.fromisoformat(x_local_date) if x_local_date else date.today()
    shelves: Dict[int, List[dict]] = {}

    for card in store.cards.values():
        elapsed = (local - card["last_review"]).days if card["last_review"] else 0
        r = retrievability(card["stability"], elapsed) if card["seen"] else 0.0
        shelves.setdefault(card["chapter"], []).append({
            "card_id": card["id"],
            "front": card["front"],
            "seen": card["seen"],
            "r": round(r, 3),
            "dust": round(1 - r, 3) if card["seen"] else 1.0,
            "due_at": card["due"].isoformat() if card["due"] else None,
            "reps": card["reps"],
        })

    out = [
        {"chapter": ch, "cards": sorted(cards, key=lambda c: c["card_id"])}
        for ch, cards in sorted(shelves.items())
    ]
    values = [c["dust"] for s in out for c in s["cards"] if c["seen"]]
    return {"shelves": out, "median_dust": round(sorted(values)[len(values) // 2], 3) if values else 0.0}


@app.post("/admin/reset")
def reset():
    store.reset()
    return {"ok": True}
