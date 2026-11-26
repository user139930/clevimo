# Frontend — PWA

## Status

Not built yet. What exists is `prototype/cognify-prototype.html`: a single-file,
clickable reference for the five screens, the encounter layer and the library.

Open it by double-clicking, or in a browser. It runs offline, needs no server,
and stores its state in `localStorage`. Use it to settle layout questions
before writing components.

The prototype and the API are now aligned on the same formula
`R(t) = 0.9^(t/S)`, so a dust value shown in the prototype means the same thing
as a dust value returned by `GET /library`.

## What to build, in order

| # | Screen | Source of truth |
|---|---|---|
| 1 | Goal capture | Prototype: onboarding view |
| 2 | Contract | `POST /goals` → `contract` |
| 3 | Today | `GET /today` → `segments[3]` |
| 4 | Review / encounter | `POST /review` → `stability`, `damage`, `due_at` |
| 5 | Library | `GET /library` → `shelves[]` |

Each screen maps to one route and one component. Keep the components free of
arithmetic: every number they show must arrive from the API.

## Stack

```
next@15  react@19  typescript  tailwindcss  next-pwa (or a hand-written service worker)
```

## Getting started

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
```

The API is expected at `http://localhost:8000`. During development, set

```
NEXT_PUBLIC_API_BASE=http://localhost:8000
```

## Rules that come from the report

1. **No arithmetic in the client.** Dust, retrievability, stability and the
   daily plan are computed on the server. The client renders what it receives.
2. **Idempotency keys are generated on the client.** Every `POST /review`
   carries a UUID created when the answer is submitted, so a retry after a
   dropped connection cannot score the card twice.
3. **The current date is the learner's local date**, sent as `X-Local-Date`,
   never the server's date.
4. **Offline behaviour:** cache the app shell and today's items; queue reviews
   in IndexedDB and flush them on `online` and on `visibilitychange`. iOS
   clears storage after seven days of inactivity, so the queue must assume the
   server is the only durable copy.
5. **Portrait, single column, thumb zone.** Primary controls sit in the lower
   40 per cent of the screen.

## Where the prototype stops

The prototype fakes the goal parser and the curriculum compiler, and it has no
accounts. Both are Release 2 items. Do not port the fake logic into
components — call the API instead.
