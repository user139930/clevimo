// Typed client for the Cognify API.
//
// Rule that comes from the report: the client performs no arithmetic. Dust,
// retrievability, stability and the daily plan all arrive from the server.
// If the server is unreachable the client says so and shows sample data — it
// never recomputes a number locally, because a second source of truth is the
// defect this project exists to avoid.

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

export type Segment = {
  kind: "new" | "review" | "practice";
  minutes: number;
  items: { card_id: string; node_id?: string; front: string; back: string; due_days?: number }[];
};

export type Today = {
  date: string;
  has_goal: boolean;
  budget_min: number;
  segments: Segment[];
  due_total: number;
  deferred: string[];
};

export type ReviewResult = {
  card_id: string;
  stability: number;
  difficulty: number;
  retrievability: number;
  dust: number;
  due_at: string;
  damage?: number;
  stability_before?: number;
  replayed: boolean;
};

export type LibraryCard = {
  card_id: string;
  front: string;
  seen: boolean;
  r: number;
  dust: number;
  due_at: string | null;
  reps: number;
};

export type Library = {
  shelves: { chapter: number; cards: LibraryCard[] }[];
  median_dust: number;
};

export type Contract = {
  goal_id: string;
  contract: {
    outcome: string;
    milestones: { week: number; target: number }[];
    daily_budget: number;
  };
  feasibility: {
    needed_minutes: number;
    capacity_minutes: number;
    coverage: number;
    options: { key: string; label: string; days?: number; items?: number; minutes?: number }[];
  };
};

function localDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Local-Date": localDate(),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return (await res.json()) as T;
}

export async function createGoal(text: string, dailyBudget: number): Promise<Contract> {
  return call<Contract>("/goals", {
    method: "POST",
    body: JSON.stringify({ text, daily_budget: dailyBudget }),
  });
}

export async function getToday(): Promise<Today> {
  return call<Today>("/today");
}

export async function postReview(
  cardId: string,
  rating: 1 | 2 | 3 | 4,
  latencyMs: number
): Promise<ReviewResult> {
  return call<ReviewResult>("/review", {
    method: "POST",
    body: JSON.stringify({
      // Generated on the client so a retry after a dropped connection cannot
      // score the same card twice.
      idempotency_key:
        globalThis.crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      card_id: cardId,
      rating,
      latency_ms: latencyMs,
    }),
  });
}

export async function getLibrary(): Promise<Library> {
  return call<Library>("/library");
}

// ---------------------------------------------------------------- sample data
// Used only when the API is not running, so the interface can be reviewed
// without a backend. It is labelled in the UI as sample data.

export const SAMPLE_TODAY: Today = {
  date: localDate(),
  has_goal: true,
  budget_min: 15,
  segments: [
    {
      kind: "new",
      minutes: 5,
      items: [
        { card_id: "s1", front: "appointment", back: "预约；约会" },
        { card_id: "s2", front: "reservation", back: "预订" },
        { card_id: "s3", front: "equipment", back: "设备" },
      ],
    },
    {
      kind: "review",
      minutes: 4,
      items: [
        { card_id: "s4", front: "procedure", back: "程序；步骤", due_days: 6 },
        { card_id: "s5", front: "criterion", back: "标准" , due_days: 9 },
      ],
    },
    { kind: "practice", minutes: 6, items: [] },
  ],
  due_total: 2,
  deferred: [],
};

export const SAMPLE_LIBRARY: Library = {
  shelves: [1, 2, 3, 4].map((chapter) => ({
    chapter,
    cards: Array.from({ length: 10 }, (_, i) => ({
      card_id: `s${chapter}${i}`,
      front: `word ${chapter}-${i}`,
      seen: i < 7,
      r: i < 7 ? 0.95 - i * 0.12 : 0,
      dust: i < 7 ? 0.05 + i * 0.12 : 1,
      due_at: null,
      reps: i < 7 ? 2 : 0,
    })),
  })),
  median_dust: 0.29,
};
