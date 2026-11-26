"""
Cognify — daily scheduler (deterministic core).

The scheduler answers one question: given the current state of every card, a
time budget and a list of unlearned nodes, what should the learner do today?

It is a greedy allocator under a budget constraint. It is deliberately simple
enough to be explained line by line during a demonstration, and it contains no
randomness and no model call.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, List, Sequence

from .memory import retrievability

# Seconds assumed per action. These are estimates for budgeting, not deadlines.
SECONDS_PER_REVIEW = 8
SECONDS_PER_NEW_ITEM = 35

# Share of the budget reserved for review in standard mode.
REVIEW_SHARE = 0.60

# In floor mode the whole budget goes to review.
FLOOR_BUDGET_MIN = 5

# New material is capped independently of the budget. Filling an empty review
# queue with new cards would otherwise introduce twenty-five words on day one,
# which no learner can absorb.
MAX_NEW_PER_DAY = 10


@dataclass(frozen=True)
class DueCard:
    card_id: str
    node_id: str
    chapter: int
    stability: float
    elapsed_days: float
    item_type: str = "recognition"


@dataclass(frozen=True)
class NewNode:
    node_id: str
    chapter: int
    order_idx: int
    est_min: int = 1


@dataclass(frozen=True)
class PlanItem:
    card_id: str
    node_id: str
    kind: str          # "review" | "new"
    seconds: int


@dataclass(frozen=True)
class Plan:
    mode: str                 # "standard" | "floor"
    budget_min: int
    review_items: List[PlanItem]
    new_items: List[PlanItem]
    deferred_nodes: List[str]  # nodes not scheduled today; they wait in the pool

    @property
    def total_seconds(self) -> int:
        return sum(i.seconds for i in self.review_items + self.new_items)


def _urgency(card: DueCard) -> float:
    """Lower retrievability means more urgent. Ties broken by card id for stability."""
    return retrievability(card.stability, card.elapsed_days)


def build_plan(
    due_cards: Sequence[DueCard],
    new_nodes: Sequence[NewNode],
    budget_min: int = 15,
    mode: str = "standard",
) -> Plan:
    """
    Build today's plan.

    Review items are chosen first, most-forgotten first, because an item that
    is about to fall through a band boundary is worth more than one that is
    still safe. Remaining time is filled with new nodes in curriculum order.
    """
    if mode not in ("standard", "floor"):
        raise ValueError("mode must be 'standard' or 'floor'")

    budget_seconds = budget_min * 60
    if mode == "floor":
        budget_seconds = FLOOR_BUDGET_MIN * 60
        review_seconds = budget_seconds
    else:
        review_seconds = int(budget_seconds * REVIEW_SHARE)

    ordered = sorted(due_cards, key=lambda c: (_urgency(c), c.card_id))

    review_items: List[PlanItem] = []
    spent = 0
    for card in ordered:
        if spent + SECONDS_PER_REVIEW > review_seconds:
            break
        review_items.append(
            PlanItem(card_id=card.card_id, node_id=card.node_id, kind="review",
                     seconds=SECONDS_PER_REVIEW)
        )
        spent += SECONDS_PER_REVIEW

    new_items: List[PlanItem] = []
    deferred: List[str] = []

    if mode == "floor":
        # Floor mode: no new material at all. Unscheduled nodes simply wait in
        # the pool, so nothing is duplicated tomorrow.
        deferred = [n.node_id for n in new_nodes]
        return Plan("floor", FLOOR_BUDGET_MIN, review_items, [], deferred)

    remaining = budget_seconds - spent
    for node in sorted(new_nodes, key=lambda n: (n.order_idx, n.node_id)):
        if len(new_items) >= MAX_NEW_PER_DAY or remaining < SECONDS_PER_NEW_ITEM:
            deferred.append(node.node_id)
            continue
        new_items.append(
            PlanItem(card_id="", node_id=node.node_id, kind="new",
                     seconds=SECONDS_PER_NEW_ITEM)
        )
        remaining -= SECONDS_PER_NEW_ITEM

    return Plan("standard", budget_min, review_items, new_items, deferred)


def feasibility(
    target_items: int,
    minutes_per_item: float,
    days_left: int,
    daily_minutes: int,
    adherence: float = 0.8,
) -> dict:
    """
    Arithmetic behind the feasibility negotiation screen.

    Returns the coverage ratio and the three options the learner can choose
    between. The system refuses to produce an impossible schedule silently.
    """
    capacity = days_left * daily_minutes * adherence
    needed = target_items * minutes_per_item
    coverage = 1.0 if needed <= 0 else min(1.0, capacity / needed)

    return {
        "needed_minutes": round(needed, 1),
        "capacity_minutes": round(capacity, 1),
        "coverage": round(coverage, 3),
        "options": [
            {
                "key": "extend",
                "days": max(1, int(round(needed / (daily_minutes * adherence)))),
                "label": "extend the deadline",
            },
            {
                "key": "cut",
                "items": max(1, int(capacity // minutes_per_item)),
                "label": "reduce the scope",
            },
            {
                "key": "push",
                "minutes": max(1, int(round(needed / (days_left * adherence)))),
                "label": "raise the daily budget",
            },
        ],
    }
