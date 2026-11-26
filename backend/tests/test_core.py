"""
Core unit tests.

Written with plain asserts so they run with either

    python tests/test_core.py        (no dependencies, prints a summary)
    pytest                           (standard runner)

The point of the suite is not coverage for its own sake: these are the two
components whose correctness the report claims, so these are the two that are
tested.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.core.memory import (  # noqa: E402
    AGAIN, EASY, GOOD, HARD,
    CardState, band, consolidate, damage, dust, next_due_days,
    retrievability, update_difficulty, update_stability,
)
from app.core.scheduler import (  # noqa: E402
    DueCard, NewNode, build_plan, feasibility,
)


# ---------- memory ----------

def test_retrievability_anchor_points():
    assert abs(retrievability(5, 0) - 1.0) < 1e-9
    assert abs(retrievability(5, 5) - 0.90) < 1e-9      # S is the interval to 90 %
    assert abs(retrievability(5, 10) - 0.81) < 1e-9
    assert abs(retrievability(0, 3) - 1.0) < 1e-9       # never reviewed


def test_dust_is_one_minus_r():
    r = retrievability(7, 3)
    assert abs(dust(7, 3) - (1 - r)) < 1e-12


def test_band_boundaries():
    # S = 10 days: R decays as 0.9 ** (t/10)
    assert band(10, 0) == "consolidated"     # R = 1.00
    assert band(10, 10) == "consolidated"    # R = 0.90, boundary is inclusive
    assert band(10, 20) == "in_shelf"        # R = 0.81
    assert band(10, 40) == "dusty"           # R = 0.656
    assert band(10, 90) == "buried"          # R = 0.387
    assert band(1, 30) == "buried"           # R = 0.042


def test_failure_collapses_but_never_erases():
    s = update_stability(20.0, 5.0, AGAIN, 3000, elapsed_days=20)
    assert s == 7.0                          # 20 * 0.35
    assert update_stability(1.2, 5.0, AGAIN, 3000, 1) >= 1.0


def test_success_grows_and_is_ordered_by_rating():
    base = 4.0
    good = update_stability(base, 5.0, GOOD, 2000, 4)
    hard = update_stability(base, 5.0, HARD, 2000, 4)
    easy = update_stability(base, 5.0, EASY, 2000, 4)
    assert hard < good < easy


def test_speed_matters():
    fast = update_stability(4.0, 5.0, GOOD, 1500, 4)
    slow = update_stability(4.0, 5.0, GOOD, 12000, 4)
    assert fast > slow


def test_difficulty_is_bounded():
    d = 9.5
    for _ in range(20):
        d = update_difficulty(d, AGAIN)
    assert d == 10.0
    d = 1.3
    for _ in range(20):
        d = update_difficulty(d, EASY)
    assert d == 1.0


def test_growth_is_monotonic_and_bounded():
    s = 2.0
    prev = s
    for _ in range(12):
        s = update_stability(s, 5.0, GOOD, 2000, int(s))
        assert s > prev
        prev = s
    assert s <= 365.0


def test_next_due_is_at_least_one_day():
    assert next_due_days(0.4) == 1
    assert next_due_days(7.6) == 8


def test_damage_is_capped():
    # production item, fast, on a nearly forgotten card, long combo
    d = damage("production", 1000, stability=1.0, elapsed_days=10, combo=20, max_hp=40)
    assert d == 16                            # 40 % of 40
    assert damage("recognition", 12000, 1.0, 10, 0, 40) >= 1


# ---------- scheduler ----------

def _cards(n=6):
    return [
        DueCard(card_id=f"c{i}", node_id=f"n{i}", chapter=1,
                stability=2.0, elapsed_days=1 + i)
        for i in range(n)
    ]


def test_plan_fills_review_first_most_forgotten_first():
    plan = build_plan(_cards(10), [NewNode("x1", 1, 1)], budget_min=15, mode="standard")
    assert len(plan.review_items) > 0
    # the first review item must be the most forgotten card
    first = plan.review_items[0]
    assert first.card_id == "c9"


def test_plan_respects_budget():
    plan = build_plan(_cards(50), [NewNode(f"x{i}", 1, i) for i in range(50)],
                      budget_min=15, mode="standard")
    assert plan.total_seconds <= 15 * 60


def test_floor_mode_has_no_new_items_and_defers_everything():
    nodes = [NewNode(f"x{i}", 1, i) for i in range(5)]
    plan = build_plan(_cards(10), nodes, budget_min=15, mode="floor")
    assert plan.new_items == []
    assert sorted(plan.deferred_nodes) == sorted(n.node_id for n in nodes)
    assert plan.total_seconds <= 300


def test_new_items_follow_curriculum_order():
    nodes = [NewNode("n3", 1, 3), NewNode("n1", 1, 1), NewNode("n2", 1, 2)]
    plan = build_plan([], nodes, budget_min=30, mode="standard")
    assert [i.node_id for i in plan.new_items] == ["n1", "n2", "n3"]


def test_daily_new_item_cap():
    nodes = [NewNode(f"x{i}", 1, i) for i in range(40)]
    plan = build_plan([], nodes, budget_min=60, mode="standard")
    assert len(plan.new_items) <= 10


def test_standard_mode_keeps_minutes_for_new_items():
    plan = build_plan([], [NewNode(f"x{i}", 1, i) for i in range(5)],
                      budget_min=15, mode="standard")
    assert len(plan.new_items) > 0


# ---------- feasibility ----------

def test_feasibility_flags_impossible_goal():
    f = feasibility(target_items=600, minutes_per_item=1.6, days_left=28,
                    daily_minutes=15, adherence=0.8)
    assert 0.30 < f["coverage"] < 0.40
    keys = {o["key"] for o in f["options"]}
    assert keys == {"extend", "cut", "push"}


def test_feasibility_accepts_reachable_goal():
    f = feasibility(600, 1.6, days_left=84, daily_minutes=15, adherence=0.8)
    assert f["coverage"] == 1.0


# ---------- runner ----------

if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items())
             if n.startswith("test_") and callable(f)]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print(f"PASS  {name}")
        except AssertionError as exc:
            failed += 1
            print(f"FAIL  {name}  {exc}")
    print(f"\n{len(tests) - failed}/{len(tests)} passed")
    sys.exit(1 if failed else 0)
