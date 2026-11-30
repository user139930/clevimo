<img src="frontend/public/icons/logo.png" alt="Cognify" width="120" align="right" />

# Cognify — prototype v2.5

Cognify compiles a study goal into a daily plan and keeps that plan alive when
the learner falls behind. This repository is the first working slice of that
system: the deterministic core, the API surface, the database schema, and a
UI reference.

Nothing here calls a language model yet. That is deliberate — the parts that
must never vary are built and tested first.

---

## What works today

| Part | State |
|---|---|
| Memory model `R(t) = 0.9^(t/S)` | **Implemented and tested** (18 unit tests) |
| Difficulty / stability update | **Implemented and tested** |
| Daily scheduler (review-first greedy allocator) | **Implemented and tested** |
| Feasibility arithmetic | **Implemented and tested** |
| 30-day dry run | **Runs, produces a deterministic table** |
| REST API (4 endpoints) | Implemented, in-memory store |
| PostgreSQL schema (10 tables) | Written, not yet connected |
| Next.js app (5 screens + gap registry) | Implemented, not yet compiled against `node_modules` |
| PWA manifest and service worker | Written; the worker is not registered yet |

Run the tests:

```bash
cd backend
python tests/test_core.py
```

Expected: `18/18 passed`.

Run the 30-day dry run:

```bash
cd backend
python tools/simulate.py
```

It prints one row per day — reviews served, new items introduced, cards that
reached stability ≥ 7 days, and median dust. The seed is fixed, so the table
is identical on every machine, which is what makes it citable in a report.

---

## Layout

```
backend/
  app/core/memory.py      R(t), dust, stability and difficulty updates, damage
  app/core/scheduler.py   budget allocator, floor mode, feasibility arithmetic
  app/main.py             FastAPI: /goals /today /review /library
  tests/test_core.py      18 assertions over the two core modules
  tools/simulate.py       30-day deterministic dry run
db/schema.sql             10 tables, indexes, constraints, idempotency key
frontend/
  app/                    Next.js App Router: layout, page, styles
  components/screens.tsx  the five screens and the encounter loop
  lib/api.ts              typed client; no arithmetic in the browser
  lib/gaps.ts             the gap registry behind the 待完善 chips
  public/                 icons, manifest.json, sw.js
  prototype/              single-file clickable reference
docs/TODO.md              who does what, with acceptance criteria
```

## Where the work stands

The interface marks its own unfinished parts. Every screen carries a small
**待完善** chip where something is faked, and the header button opens the full
list, grouped by status and owner. `docs/TODO.md` is generated from the same
registry, so the interface and the checklist cannot drift apart.

- 5 features are wired end to end
- 3 have a real interface over mocked data
- 10 have not been started

## Front end

```bash
cd frontend
npm install
npm run dev            # http://localhost:3000
```

Without a running backend the app still opens and clearly says it is showing
sample data — it never recomputes a number in the browser.

---

## Run the API

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Then open <http://localhost:8000/docs> — FastAPI generates an interactive page
where every endpoint can be called without writing code.

Quick smoke test:

```bash
curl -X POST localhost:8000/goals -H "Content-Type: application/json" \
     -d "{\"text\":\"我想學英文\",\"daily_budget\":15}"

curl localhost:8000/today
```

---

## How the pieces fit

1. `POST /goals` returns a contract and a node skeleton. Today this is a
   template; the model-facing version replaces only this function.
2. `GET /today` asks the scheduler for the day's plan. The scheduler reads
   card state, fills the review portion first (most-forgotten first), then
   fills the remainder with new nodes in curriculum order, capped at ten new
   items a day.
3. `POST /review` updates stability and difficulty and returns the next due
   date. It requires an `idempotency_key`: a retried request must not score
   twice.
4. `GET /library` returns per-card dust, which is exactly `1 - R`.

The rule that holds the design together: **anything that can be recomputed is
not stored**. There is no retrievability column and no plan table. What is
stored is evidence — every review, and one row per user per day.

---

## Connecting the database

`db/schema.sql` is ready to load:

```bash
createdb cognify
psql cognify -f db/schema.sql
```

To wire it up, replace the `Store` class in `app/main.py` with SQLAlchemy
models mirroring the schema. Every endpoint already returns the same field
names the tables use, so the change is contained to that one class.

---

## Conventions

- Python 3.11+, type hints everywhere, no framework in `app/core/`.
- `app/core/` must stay pure: no I/O, no randomness, no network. This is what
  allows it to be tested and explained line by line.
- All timestamps in UTC; the learner's local date arrives as `X-Local-Date`.
- Migrations use Alembic once the database is connected.

---

## What this is not

It is not a finished app. There is no authentication, no uploads, no model
calls, and no front end beyond the HTML prototype. Those are Release 2 items
in the initial report, and the schema already reserves room for them.

## Prototype version

`frontend/prototype/cognify-prototype.html` — **v2.5** (single-file build, latest).
Live installable build: <https://user139930.github.io/cognify/>

Older reference copies (do not extend these):

| File | Version | Note |
|---|---|---|
| `frontend/prototype/cognify-prototype.html` | v2.5 | current — extend this one |
| `gh-pages` branch | v2.5 | deployed build with manifest + service worker |

The database schema lives in `db/schema.sql` (ten tables), and the API in
`backend/app/main.py`. To add a feature that needs persistence, add the table to
`schema.sql` and the endpoint to `main.py`, then call it from the prototype.
