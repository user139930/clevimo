"""
Thirty-day dry run of the deterministic core.

This is not the evaluation study; it is a sanity check that the scheduler and
the memory model behave sensibly over time. It answers three questions a
reviewer is likely to ask:

    - does the review queue stabilise, or does it grow without bound?
    - do cards actually reach the consolidated band?
    - how much of each session ends up being review rather than new material?

Run with:  python tools/simulate.py
Output is deterministic: the seed is fixed, so the same table is produced every
time, which is what makes it usable in a report.
"""

from __future__ import annotations

import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.core.memory import (  # noqa: E402
    AGAIN, GOOD, EASY,
    dust, next_due_days, retrievability, update_difficulty, update_stability,
)
from app.core.scheduler import DueCard, NewNode, build_plan  # noqa: E402

DAYS = 30
CHAPTERS = 4
CARDS_PER_CHAPTER = 10
DAILY_BUDGET = 15
ADHERENCE = 0.8          # probability the learner opens the app at all
P_CORRECT = 0.75
SEED = 20261127


class Card:
    __slots__ = ("card_id", "chapter", "order", "stability", "difficulty",
                 "last_day", "due_day", "seen", "reps")

    def __init__(self, card_id, chapter, order):
        self.card_id = card_id
        self.chapter = chapter
        self.order = order
        self.stability = 0.0
        self.difficulty = 5.0
        self.last_day = None
        self.due_day = None
        self.seen = False
        self.reps = 0


def build_deck():
    deck = []
    k = 0
    for ch in range(1, CHAPTERS + 1):
        for i in range(CARDS_PER_CHAPTER):
            deck.append(Card(f"c{k:02d}", ch, k))
            k += 1
    return deck


def run():
    rng = random.Random(SEED)
    deck = build_deck()
    by_id = {c.card_id: c for c in deck}

    print(f"{'day':>4} {'open':>5} {'review':>7} {'new':>4} {'queue':>6} "
          f"{'S>=7':>6} {'med dust':>9}")
    print("-" * 50)

    for day in range(1, DAYS + 1):
        opened = rng.random() < ADHERENCE

        due = [
            DueCard(c.card_id, c.card_id, c.chapter, c.stability,
                    day - c.last_day)
            for c in deck if c.seen and c.due_day is not None and c.due_day <= day
        ]
        unseen = [NewNode(c.card_id, c.chapter, c.order) for c in deck if not c.seen]

        plan = build_plan(due, unseen, budget_min=DAILY_BUDGET,
                          mode="standard" if opened else "floor")

        if opened:
            for item in plan.review_items:
                card = by_id[item.card_id]
                correct = rng.random() < P_CORRECT
                rating = GOOD if correct else AGAIN
                if rng.random() < 0.25:
                    rating = EASY if correct else rating
                latency = rng.randint(1500, 12000)
                card.stability = update_stability(
                    card.stability, card.difficulty, rating, latency,
                    day - card.last_day)
                card.difficulty = update_difficulty(card.difficulty, rating)
                card.last_day = day
                card.due_day = day + next_due_days(card.stability)
                card.reps += 1

            for item in plan.new_items:
                card = by_id[item.node_id]
                card.seen = True
                card.stability = 1.0
                card.last_day = day
                card.due_day = day + 1
                card.reps = 1

        seen = [c for c in deck if c.seen]
        consol = [c for c in seen if c.stability >= 7.0]
        dusts = sorted(dust(c.stability, day - c.last_day) for c in seen if c.last_day)
        med = dusts[len(dusts) // 2] if dusts else 0.0

        print(f"{day:>4} {('yes' if opened else 'no'):>5} "
              f"{len(plan.review_items):>7} {len(plan.new_items):>4} "
              f"{len(due):>6} {len(consol):>7} {med:>9.2f}")

    print("-" * 50)
    seen = [c for c in deck if c.seen]
    print(f"cards introduced : {len(seen)} / {len(deck)}")
    print(f"total reviews    : {sum(c.reps for c in deck)}")
    print(f"mean stability   : {sum(c.stability for c in seen) / max(1, len(seen)):.1f} days")


if __name__ == "__main__":
    run()
