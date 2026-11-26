-- Cognify — PostgreSQL schema (v1)
-- Ten tables, matching Figure 17 of the initial report.
-- Release 1: users, goals, nodes, cards, srs_state, reviews, daily_sessions, llm_telemetry_logs
-- Release 2: commitment_rules, vouchers
--
-- Design rule: anything that can be recomputed is not stored. Retrievability is
-- a pure function of (now - last_review_at, stability), so there is no R column.
-- The daily plan is computed on request, so there is no plan table. What *is*
-- stored is the evidence: every review, and one row per day per user.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------- Release 1 ----------

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nickname        VARCHAR(40)  NOT NULL,
    email_hash      VARCHAR(64)  NOT NULL UNIQUE,   -- hash only; no plaintext email
    locale          CHAR(5)      NOT NULL DEFAULT 'zh-HK',
    timezone        VARCHAR(50)  NOT NULL DEFAULT 'Asia/Hong_Kong',
    experiment_arm  VARCHAR(10)  NOT NULL DEFAULT 'elastic'
                    CHECK (experiment_arm IN ('elastic', 'strict')),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE goals (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic          VARCHAR(80)  NOT NULL,
    status         VARCHAR(16)  NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'active', 'completed', 'abandoned')),
    level          VARCHAR(20),
    deadline       DATE         NOT NULL,
    daily_budget   SMALLINT     NOT NULL CHECK (daily_budget BETWEEN 5 AND 60),
    adherence_est  REAL         NOT NULL DEFAULT 0.80 CHECK (adherence_est > 0 AND adherence_est <= 1),
    outcome        TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX goals_user_idx ON goals (user_id, status);

CREATE TABLE nodes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id       UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    chapter       SMALLINT     NOT NULL,
    title         VARCHAR(120) NOT NULL,
    est_min       SMALLINT     NOT NULL DEFAULT 1,
    order_idx     SMALLINT     NOT NULL,
    source_grade  CHAR(1)      NOT NULL CHECK (source_grade IN ('A', 'B', 'C'))
);
CREATE INDEX nodes_goal_order_idx ON nodes (goal_id, order_idx);

CREATE TABLE cards (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    node_id    UUID NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    front      TEXT         NOT NULL,
    back       TEXT         NOT NULL,
    item_type  VARCHAR(20)  NOT NULL DEFAULT 'recognition'
               CHECK (item_type IN ('recognition', 'listening', 'cloze', 'production'))
);
CREATE INDEX cards_node_idx ON cards (node_id);

-- srs_state is denormalised with user_id on purpose: GET /today must stay under
-- 200 ms without joining cards -> nodes -> goals.
CREATE TABLE srs_state (
    card_id        UUID PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stability      REAL         NOT NULL DEFAULT 0 CHECK (stability >= 0),
    difficulty     REAL         NOT NULL DEFAULT 5 CHECK (difficulty BETWEEN 1 AND 10),
    due_at         DATE         NOT NULL,
    last_review_at TIMESTAMPTZ,
    reps           SMALLINT     NOT NULL DEFAULT 0,
    lapses         SMALLINT     NOT NULL DEFAULT 0
);
CREATE INDEX srs_due_idx ON srs_state (user_id, due_at);

-- Append-only. idempotency_key makes a retried POST /review harmless.
CREATE TABLE reviews (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key  UUID         NOT NULL UNIQUE,
    card_id          UUID         NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating           SMALLINT     NOT NULL CHECK (rating BETWEEN 1 AND 4),
    latency_ms       INTEGER      NOT NULL CHECK (latency_ms >= 0),
    reviewed_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX reviews_card_time_idx ON reviews (card_id, reviewed_at DESC);

-- One row per user per local day. This is what makes the floor version
-- verifiable: a deferred node appears once, not twice.
CREATE TABLE daily_sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    local_date        DATE         NOT NULL,
    mode              VARCHAR(12)  NOT NULL CHECK (mode IN ('standard', 'floor')),
    completed_flag    BOOLEAN      NOT NULL DEFAULT FALSE,
    deferred_node_id  UUID REFERENCES nodes(id) ON DELETE SET NULL,
    UNIQUE (user_id, local_date)
);

-- Every model call is logged so the environmental claim in the report can be
-- measured rather than asserted (ISO/IEC 21031 SCI).
CREATE TABLE llm_telemetry_logs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    position_id    SMALLINT     NOT NULL,          -- 1..8, see Figure 18
    provider       VARCHAR(40)  NOT NULL,
    region         VARCHAR(10)  NOT NULL,          -- 'hk' | 'mainland'
    input_tokens   INTEGER      NOT NULL DEFAULT 0,
    output_tokens  INTEGER      NOT NULL DEFAULT 0,
    latency_ms     INTEGER      NOT NULL DEFAULT 0,
    cache_hit      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- Release 2 ----------

CREATE TABLE commitment_rules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    condition_expr  JSONB        NOT NULL,   -- {"type":"streak","days":5}
    reward_label    VARCHAR(80)  NOT NULL,
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE vouchers (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id      UUID NOT NULL REFERENCES commitment_rules(id) ON DELETE CASCADE,
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issued_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    redeemed_at  TIMESTAMPTZ
);
CREATE INDEX vouchers_user_idx ON vouchers (user_id, issued_at DESC);
