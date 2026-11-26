# TODO — who does what

Generated from the same gap registry the app uses (`frontend/lib/gaps.ts`), so
the list in the interface and the list here can never drift apart.

Three statuses:

- **real** — implemented and working end to end
- **mock** — the interface is real, the data behind it is not
- **todo** — not started

Owners follow Section 7.7 of the initial report:

| Role | Scope |
|---|---|
| **A** | Backend and algorithm — scheduler, DSR core, PostgreSQL, auth |
| **B** | AI gateway and evaluation — compiler, telemetry, experiment |
| **C** | PWA and gamification — screens, library, encounter, offline |

> The owner column in Table 12 of the report is still blank. Until the team
> confirms it, treat this file as a proposal, not an assignment.

---

## Already working

| # | Item | Owner | Where |
|---|---|---|---|
| 1 | Memory model `R(t) = 0.9^(t/S)`, stability and difficulty updates | A | `backend/app/core/memory.py` |
| 2 | Daily scheduler, floor mode, new-item cap | A | `backend/app/core/scheduler.py` |
| 3 | `POST /review` with idempotency key | A | `backend/app/main.py` |
| 4 | Library rendering driven by `dust` | C | `frontend/components/screens.tsx` |
| 5 | Encounter screen with damage and health | C | `frontend/components/screens.tsx` |

---

## A — backend and algorithm

- [ ] **PostgreSQL.** Replace `Store` in `app/main.py` with SQLAlchemy models
      over `db/schema.sql`. Acceptance: `GET /today` reads from the database,
      the four endpoints keep the same response shape, `pytest` still passes.
- [ ] **Auth.** Email + one-time code. `users.email_hash` already exists.
      Acceptance: two browsers, two accounts, no cross-reading of rows.
- [ ] **Migrations.** Alembic baseline from `schema.sql`.
      Acceptance: `alembic upgrade head` on an empty database produces all ten tables.
- [ ] **Index check.** Confirm `srs_state(user_id, due_at)` is used by
      `GET /today`. Acceptance: `EXPLAIN` shows an index scan, not a seq scan.

## B — AI gateway and evaluation

- [ ] **Goal parser.** Replace the template in `create_goal` with a model call.
      Acceptance: a sentence produces a structured goal; a schema violation
      retries twice, then falls back to the template; the UI never sees an error.
- [ ] **Curriculum compiler.** Two stages: chapter skeleton in under ten
      seconds, cards expanded in the background.
      Acceptance: first screen within ten seconds on a cold cache.
- [ ] **Weekly review.** Read the week's statistics, produce prose plus a
      proposed change. Acceptance: nothing changes unless the learner accepts.
- [ ] **PDF ingestion.** Text-layer only, 30 pages maximum, page references kept.
      Acceptance: every extracted item resolves back to a page number.
- [ ] **Telemetry.** Write one row to `llm_telemetry_logs` per model call.
      Acceptance: the environmental figures in the report can be computed from
      this table alone.
- [ ] **Evaluation export.** Completion, retention, recovery → CSV.
      Acceptance: runs on a seeded database without manual SQL.

## C — PWA and gamification

- [ ] **Offline queue.** Reviews queued in IndexedDB while offline, flushed on
      `online` and on `visibilitychange`.
      Acceptance: answer five items in airplane mode, re-enable the network,
      all five appear once in `reviews` — not twice.
- [ ] **Feasibility screen.** The API already returns coverage and three
      options; the screen does not exist yet.
      Acceptance: a four-week goal produces 35 % coverage and three usable choices.
- [ ] **Commitment rules and vouchers.** IF-THEN conditions, issued vouchers,
      redemption record. Release 2.
- [ ] **i18n.** Extract every string into a catalogue; separate interface
      language from learning language.
- [ ] **Installability.** Register the service worker (`public/sw.js` exists but
      is not registered yet). Acceptance: Chrome shows the install prompt;
      airplane mode still opens the app shell.
- [ ] **Accessibility.** Contrast to WCAG AA; respect `prefers-reduced-motion`.

---

## Order to work in

1. **A** connects PostgreSQL — everything else becomes easier once data persists.
2. **C** registers the service worker and finishes the feasibility screen —
   those two complete the storey that is demoed at the interim presentation.
3. **B** replaces the two mocked model-facing functions — last, because the
   interface must not depend on a network call to render.

## Definition of done for every item

An item is done when a short sentence can be said out loud and checked by
someone else:

> "Open X, do Y, and you should see Z."

If that sentence cannot be written, the item is not done — it is only started.
