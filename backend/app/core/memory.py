"""
Cognify — memory model (deterministic core).

Everything in this module is a pure function of its arguments: no I/O, no
randomness, no model calls. Same input always produces the same output, which
is what allows the scheduler and the stability update to be unit-tested and
explained during a demonstration.

Model
-----
Retrievability decays as

    R(t) = 0.9 ** (t / S)

where t is the number of days since the last review and S is the stability in
days, defined as the interval after which retrievability has fallen to 0.90.
This matches the Difficulty-Stability-Retrievability convention used by FSRS,
so a later switch to a power-law curve keeps the same physical unit.

Dust shown in the interface is simply 1 - R.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

# Retention target used to define stability.
TARGET_RETENTION = 0.90

# Dust bands, expressed on retrievability. A band boundary is where the
# scheduler stops treating an item as safe.
BANDS = (
    ("consolidated", 0.90, 1.00),
    ("in_shelf", 0.70, 0.90),
    ("dusty", 0.40, 0.70),
    ("buried", 0.00, 0.40),
)

# Ratings, following the four-button convention.
AGAIN, HARD, GOOD, EASY = 1, 2, 3, 4


@dataclass(frozen=True)
class CardState:
    """Persisted state of one card. Immutable: updates return a new state."""

    stability: float = 0.0      # S, in days
    difficulty: float = 5.0     # D, 1.0 (easy) .. 10.0 (hard)
    reps: int = 0
    lapses: int = 0


def retrievability(stability: float, elapsed_days: float) -> float:
    """R(t). Stability <= 0 means "never reviewed", which returns 1.0."""
    if stability <= 0:
        return 1.0
    if elapsed_days <= 0:
        return 1.0
    return TARGET_RETENTION ** (elapsed_days / stability)


def dust(stability: float, elapsed_days: float) -> float:
    """Dust opacity shown by the library: exactly 1 - R."""
    return 1.0 - retrievability(stability, elapsed_days)


def band(stability: float, elapsed_days: float) -> str:
    """Name of the dust band the card currently sits in."""
    r = retrievability(stability, elapsed_days)
    for name, low, high in BANDS:
        if low <= r < high or (high == 1.00 and r == 1.0):
            return name
    return "buried"


def _speed_factor(latency_ms: int) -> float:
    """Fast answers are evidence of fluent retrieval."""
    if latency_ms <= 4000:
        return 1.0
    if latency_ms <= 10000:
        return 0.7
    return 0.4


def _rating_multiplier(rating: int) -> float:
    return {AGAIN: 0.0, HARD: 0.8, GOOD: 1.0, EASY: 1.3}.get(rating, 1.0)


def update_difficulty(difficulty: float, rating: int) -> float:
    """
    Difficulty drifts with the answer but never locks up, which is the failure
    mode of SM-2 ("ease hell"). The update is bounded to 1.0 .. 10.0.
    """
    delta = {AGAIN: +1.0, HARD: +0.4, GOOD: 0.0, EASY: -0.5}.get(rating, 0.0)
    return min(10.0, max(1.0, difficulty + delta))


def update_stability(
    stability: float,
    difficulty: float,
    rating: int,
    latency_ms: int,
    elapsed_days: float,
) -> float:
    """
    Return the new stability after one review.

    A failed review collapses the interval but never erases the card: the floor
    is one day, so nothing is reset to zero. A successful review grows the
    interval in proportion to how difficult the card is and how easily it was
    recalled, with diminishing returns at large stability.
    """
    if rating == AGAIN:
        return max(1.0, stability * 0.35)

    multiplier = _rating_multiplier(rating) * _speed_factor(latency_ms)

    # Harder cards grow more slowly; the term keeps a positive gain even at D=10.
    difficulty_scale = (11.0 - difficulty) / 10.0

    # Diminishing returns: doubling a 30-day interval is worth less than
    # doubling a 3-day interval.
    growth = 1.0 + (2.2 * multiplier * difficulty_scale) / math.sqrt(max(1.0, stability))

    return min(365.0, max(1.0, stability * growth))


def next_due_days(stability: float) -> int:
    """Whole days until the next review, at least one."""
    return max(1, int(round(stability)))


def consolidate(state: CardState, elapsed_days: float) -> bool:
    """A card counts as consolidated when it is in the top band."""
    return band(state.stability, elapsed_days) == "consolidated"


def damage(
    item_type: str,
    latency_ms: int,
    stability: float,
    elapsed_days: float,
    combo: int = 0,
    max_hp: int = 100,
) -> int:
    """
    Display damage for the encounter screen.

    This is a monotonic projection of consolidation strength, not the stability
    update itself: it is computed from the same evidence (item type, speed,
    current forgetting) so that the number on screen cannot disagree with the
    model. It is capped at 40 per cent of the opponent's health so that a
    single item cannot end an encounter.
    """
    base = {"recognition": 10, "listening": 15, "cloze": 20, "production": 30}
    b = base.get(item_type, 10)

    r = retrievability(stability, elapsed_days)
    forgetting = 1.2 if r < 0.40 else 1.0 if r < 0.70 else 0.8
    combo_multiplier = 1.0 + 0.15 * combo

    raw = b * _speed_factor(latency_ms) * forgetting * combo_multiplier
    return max(1, min(int(round(max_hp * 0.40)), int(round(raw))))
