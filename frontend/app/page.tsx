"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  Contract,
  Library,
  SAMPLE_LIBRARY,
  SAMPLE_TODAY,
  Today,
  createGoal,
  getLibrary,
  getToday,
} from "../lib/api";
import { GAP_COUNT } from "../lib/gaps";
import {
  ContractScreen,
  EncounterScreen,
  GapPanel,
  GoalScreen,
  LibraryScreen,
  ProgressScreen,
  TodayScreen,
} from "../components/screens";

type View = "goal" | "contract" | "today" | "library" | "progress" | "encounter";
type EncItem = { card_id: string; front: string; back: string };

export default function Page() {
  const [view, setView] = useState<View>("goal");
  const [contract, setContract] = useState<Contract | null>(null);
  const [today, setToday] = useState<Today>(SAMPLE_TODAY);
  const [library, setLibrary] = useState<Library>(SAMPLE_LIBRARY);
  const [online, setOnline] = useState<boolean | null>(null);
  const [hasGoal, setHasGoal] = useState(false);
  const [gapOpen, setGapOpen] = useState(false);
  const [items, setItems] = useState<EncItem[]>([]);
  const [label, setLabel] = useState("新学");
  const [week, setWeek] = useState<boolean[]>([false, false, false, false, false]);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      const [t, l] = await Promise.all([getToday(), getLibrary()]);
      setToday(t);
      setLibrary(l);
      setOnline(true);
      setHasGoal(Boolean(t.has_goal));
      setView(t.has_goal ? "today" : "goal");
    } catch {
      setOnline(false);
      setHasGoal(false);
      setToday(SAMPLE_TODAY);
      setLibrary(SAMPLE_LIBRARY);
      setView("goal");
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitGoal(text: string, minutes: number) {
    setBusy(true);
    try {
      const c = await createGoal(text, minutes);
      setContract(c);
      setOnline(true);
      setView("contract");
    } catch {
      setOnline(false);
      setContract({
        goal_id: "sample",
        contract: {
          outcome: `${text} — 600 items by 12 weeks（示例数据）`,
          milestones: [
            { week: 4, target: 200 },
            { week: 8, target: 400 },
            { week: 12, target: 600 },
          ],
          daily_budget: minutes,
        },
        feasibility: {
          needed_minutes: 960,
          capacity_minutes: 1008,
          coverage: 1,
          options: [],
        },
      });
      setView("contract");
    } finally {
      setBusy(false);
    }
  }

  function start(kind: "new" | "review" | "practice") {
    const pick = (k: "new" | "review") =>
      today.segments.find((s) => s.kind === k)?.items ?? [];

    // Practice borrows the review queue; if that queue is empty it falls back to
    // new items, so the third card never becomes a dead end.
    let list = kind === "practice" ? pick("review") : pick(kind);
    if (list.length === 0) list = pick("new");
    if (list.length === 0) {
      setView("goal");
      return;
    }

    setItems(
      list.slice(0, 4).map((i) => ({ card_id: i.card_id, front: i.front, back: i.back }))
    );
    setLabel(kind === "new" ? "新学" : kind === "review" ? "复习" : "实战");
    setView("encounter");
  }

  function finishEncounter() {
    setWeek((w) => {
      const next = [...w];
      const idx = next.findIndex((x) => !x);
      if (idx >= 0) next[idx] = true;
      return next;
    });
    setView("today");
  }

  const titles: Record<View, string> = {
    goal: "新目标",
    contract: "契约",
    today: "今天",
    library: "书架",
    progress: "进度",
    encounter: label,
  };

  return (
    <div id="app">
      <header className="top">
        <Image src="/icons/icon-192.png" alt="" width={26} height={26} />
        <span className="name">Cognify</span>
        <div className="spacer" />
        <button className="btn" onClick={() => setGapOpen(true)}>
          缺口 {GAP_COUNT.mock + GAP_COUNT.todo}
        </button>
      </header>

      <main>
        {online === false && (
          <div className="banner">
            后端未连上，显示的是示例数据。启动时会开两个黑窗，等 API 那个窗口出现
            <code> Uvicorn running </code>
            再刷新本页。
          </div>
        )}

        {view === "goal" && <GoalScreen onSubmit={submitGoal} hasGoal={hasGoal} />}

        {view === "contract" && contract && (
          <ContractScreen contract={contract} onAccept={() => setView("today")} />
        )}

        {view === "today" && hasGoal && (
          <TodayScreen
            today={today}
            week={week}
            onStart={start}
            onFloor={() => start("review")}
          />
        )}

        {view === "today" && !hasGoal && (
          <>
            <h1>今天</h1>
            <div className="empty-hint">
              还没有学习目标，所以今天没有安排。
              <br />
              先告诉我你想学什么，系统才会排出计划。
            </div>
            <button className="btn primary" onClick={() => setView("goal")}>
              去设定目标
            </button>
          </>
        )}

        {view === "library" && <LibraryScreen library={library} />}
        {view === "progress" && <ProgressScreen week={week} />}
        {view === "encounter" && (
          <EncounterScreen items={items} label={label} onExit={finishEncounter} />
        )}

        {busy && <p className="tiny">正在生成契约…</p>}
      </main>

      <nav className="tabs">
        <button className={view === "today" ? "on" : ""} onClick={() => setView("today")}>
          <b>◉</b>今天
        </button>
        <button
          className={view === "library" ? "on" : ""}
          onClick={() => {
            setView("library");
            void getLibrary().then(setLibrary).catch(() => undefined);
          }}
        >
          <b>▤</b>书架
        </button>
        <button
          className={view === "progress" ? "on" : ""}
          onClick={() => setView("progress")}
        >
          <b>◔</b>进度
        </button>
        <button className={view === "goal" ? "on" : ""} onClick={() => setView("goal")}>
          <b>＋</b>新目标
        </button>
      </nav>

      <div className="status">
        {online === true ? "API 已连接" : online === false ? "示例数据" : "连接中…"}
      </div>

      {gapOpen && <GapPanel onClose={() => setGapOpen(false)} />}
    </div>
  );
}
