"use client";

import { useEffect, useRef, useState } from "react";
import {
  Contract,
  Library,
  ReviewResult,
  Segment,
  Today,
  postReview,
} from "../lib/api";
import { GAPS, GAP_COUNT, OWNERS, gapById } from "../lib/gaps";

// ---------------------------------------------------------------- gap chip

export function GapChip({ id }: { id: string }) {
  const gap = gapById(id);
  if (!gap) return null;
  return (
    <span className="gapchip" title={`${gap.note}（负责人：${OWNERS[gap.owner]}）`}>
      待完善 · {gap.owner}
    </span>
  );
}

// ---------------------------------------------------------------- gap panel

export function GapPanel({ onClose }: { onClose: () => void }) {
  const groups: { key: "real" | "mock" | "todo"; label: string }[] = [
    { key: "real", label: "真实" },
    { key: "mock", label: "模拟" },
    { key: "todo", label: "未做" },
  ];

  return (
    <div className="gap-panel">
      <div className="head">
        <strong style={{ fontSize: 15 }}>缺口清单</strong>
        <div className="grow" />
        <button className="btn" onClick={onClose}>
          返回
        </button>
      </div>
      <div className="body">
        <p className="lead" style={{ marginBottom: 12 }}>
          这份清单是给队友看的，不是给用户看的。
          {GAP_COUNT.real} 项已真实接通，{GAP_COUNT.mock} 项界面真、数据假，
          {GAP_COUNT.todo} 项还没开始。
        </p>

        {groups.map((g) => (
          <div key={g.key}>
            <h2>{g.label}（{GAPS.filter((x) => x.status === g.key).length}）</h2>
            {GAPS.filter((x) => x.status === g.key).map((item) => (
              <div className="row" key={item.id}>
                <div className={`st ${item.status}`} title={OWNERS[item.owner]}>{item.owner}</div>
                <div className="nm">
                  <b>{item.title}</b>
                  <span>{item.note}</span>
                  {item.link && (
                    <span style={{ color: "#3b6ea5", marginTop: 2 }}>
                      <code style={{ fontSize: 11 }}>{item.link}</code>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}

        <p className="tiny">
          负责人按初始报告 7.7 节的角色划分：A 后端与算法，B AI 网关与评估，C PWA 与游戏化。
          报告表格里的负责人一栏仍是空白，等组内确认后再填。
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 1. goal

export function GoalScreen({
  onSubmit,
  hasGoal,
}: {
  onSubmit: (text: string, minutes: number) => void;
  hasGoal?: boolean;
}) {
  const [text, setText] = useState("我想学英文");
  const [minutes, setMinutes] = useState(15);

  return (
    <>
      <p className="tag">Step 1 · 说一句{hasGoal ? " · 已有进行中的目标" : ""}</p>
      <h1>我想学什么？</h1>
      <p className="lead">
        说一句话就行。系统会把它拆成每天 {minutes} 分钟，之后你不用再想「今天做什么」。
      </p>

      <div style={{ marginBottom: 15 }}>
        <p className="tiny" style={{ marginBottom: 7 }}>你的目标</p>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          style={{
            width: "100%",
            padding: 14,
            fontSize: 16,
            fontFamily: "inherit",
            border: "1px solid var(--line)",
            borderRadius: 12,
            background: "var(--card)",
            color: "var(--ink)",
          }}
        />
      </div>

      <div>
        <p className="tiny" style={{ marginBottom: 7 }}>每天能花多久</p>
        <div style={{ display: "flex", gap: 8 }}>
          {[10, 15, 30].map((m) => (
            <button
              key={m}
              onClick={() => setMinutes(m)}
              className="btn"
              style={
                m === minutes
                  ? { background: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }
                  : undefined
              }
            >
              {m} 分钟
            </button>
          ))}
        </div>
      </div>

      <button className="btn primary" onClick={() => onSubmit(text, minutes)}>
        生成学习契约
      </button>
      <p className="tiny">
        目标解析目前是模板。真实版本由模型完成，并会先判断这个目标能不能拆——见缺口清单。
        <GapChip id="goal-parser" />
      </p>
    </>
  );
}

// ---------------------------------------------------------------- 2. contract

export function ContractScreen({
  contract,
  onAccept,
}: {
  contract: Contract;
  onAccept: () => void;
}) {
  const c = contract.contract;
  const f = contract.feasibility;

  return (
    <>
      <p className="tag">Step 2 · 契约</p>
      <h1>你的学习契约</h1>
      <p className="lead">{c.outcome}</p>

      <div className="panel">
        <div className="kv">
          <span>每天</span>
          <b>{c.daily_budget} 分钟</b>
        </div>
        <div className="kv">
          <span>可行性覆盖</span>
          <b style={{ color: f.coverage < 0.95 ? "var(--warn)" : "#1f6b4f" }}>
            {Math.round(f.coverage * 100)}%
          </b>
        </div>
        <div className="kv">
          <span>需要 / 可用</span>
          <b>
            {Math.round(f.needed_minutes)} / {Math.round(f.capacity_minutes)} 分钟
          </b>
        </div>
      </div>

      <h2>里程碑</h2>
      {c.milestones.map((m) => (
        <div className="kv" key={m.week}>
          <span>第 {m.week} 周</span>
          <b>{m.target} 个词</b>
        </div>
      ))}

      {f.coverage < 0.95 && (
        <p className="tiny" style={{ color: "var(--warn)" }}>
          覆盖不足 95%。真实版本会在这里弹出三个选项（延长 / 减量 / 加时），让你先选再签。
          <GapChip id="feasibility" />
        </p>
      )}

      <button className="btn primary" onClick={onAccept}>
        接受契约
      </button>
      <p className="tiny">
        契约数字由后端算出，客户端只显示。<GapChip id="contract" />
      </p>
    </>
  );
}

// ---------------------------------------------------------------- 3. today

export function TodayScreen({
  today,
  week,
  onStart,
  onFloor,
}: {
  today: Today;
  week: boolean[];
  onStart: (kind: "new" | "review" | "practice") => void;
  onFloor: () => void;
}) {
  const seg = (k: Segment["kind"]) => today.segments.find((s) => s.kind === k);
  const newSeg = seg("new");
  const reviewSeg = seg("review");
  const practiceSeg = seg("practice");

  const row = (k: "new" | "review" | "practice", n: string, title: string, sub: string) => (
    <button className="task" onClick={() => onStart(k)} disabled={!sub}>
      <div className="num">{n}</div>
      <div className="txt">
        <b>{title}</b>
        <span>{sub || "今天没有内容"}</span>
      </div>
      <div className="go">{sub ? "开始 ›" : ""}</div>
    </button>
  );

  return (
    <>
      <p className="tag">今天 · 一局 {today.budget_min} 分钟</p>
      <h1>今天</h1>

      <div className="allowance">
        {week.map((done, i) => (
          <i key={i} className={done ? "on" : ""} />
        ))}
      </div>
      <p className="tiny" style={{ marginTop: 2 }}>
        本周完成 {week.filter(Boolean).length} / 5 天
      </p>

      {row(
        "new",
        "1",
        `新学 · 约 ${newSeg?.minutes ?? 0} 分钟`,
        newSeg && newSeg.items.length > 0 ? `${newSeg.items.length} 个新词 · 首次认记` : ""
      )}
      {row(
        "review",
        "2",
        `复习 · 约 ${reviewSeg?.minutes ?? 0} 分钟`,
        reviewSeg && reviewSeg.items.length > 0
          ? `${today.due_total} 张到期，本次出 ${reviewSeg.items.length} 张`
          : ""
      )}
      {row(
        "practice",
        "3",
        `实战 · 约 ${practiceSeg?.minutes ?? 0} 分钟`,
        "混合出题，考的是提取不是认记"
      )}

      <button className="btn ghost" onClick={onFloor}>
        今天没空 → 切成 5 分钟保底版
      </button>
      <p className="tiny">
        保底版只做复习，没学的新词整体顺延，不会堆到明天变成欠账。
      </p>
    </>
  );
}

// ---------------------------------------------------------------- 4. encounter

type EncItem = { card_id: string; front: string; back: string };

export function EncounterScreen({
  items,
  label,
  onExit,
}: {
  items: EncItem[];
  label: string;
  onExit: () => void;
}) {
  const [i, setI] = useState(0);
  const [hp, setHp] = useState(items.length * 8);
  const maxHp = items.length * 8;
  const [combo, setCombo] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState<{ text: string; ok: boolean } | null>(null);
  const t0 = useRef<number>(Date.now());

  const card = items[i];

  useEffect(() => {
    t0.current = Date.now();
    setFb(null);
  }, [i]);

  if (!card) {
    return (
      <>
        <p className="tag">结算</p>
        <h1>{hp <= 0 ? "这一局清空了" : "没清空这一章"}</h1>
        <p className="lead">
          {hp <= 0
            ? "不是拿到了奖励，是这几张卡真的稳了。下周它还会回来一点。"
            : "出手用完了，但这一章什么都没丢。进度、契约、书架上的灰，全部保留。"}
        </p>
        <button className="btn primary" onClick={onExit}>
          回到今天
        </button>
      </>
    );
  }

  async function answer(correct: boolean) {
    if (busy) return;
    setBusy(true);
    const latency = Date.now() - t0.current;
    try {
      const r: ReviewResult = await postReview(
        card.card_id,
        correct ? 3 : 1,
        latency
      );
      const dmg = r.damage ?? (correct ? 8 : 0);
      setHp((h) => Math.max(0, h - (correct ? dmg : -2)));
      setCombo((c) => (correct ? c + 1 : 0));
      setFb({
        ok: correct,
        text: correct
          ? `造成 ${dmg} 点伤害。稳定度 ${r.stability_before ?? 0} → ${r.stability} 天，下次 ${r.due_at}。`
          : `答案是「${card.back}」。对手回了 2 点。稳定度回落到 ${r.stability} 天。`,
      });
    } catch {
      setFb({ ok: false, text: "后端没有响应。这是样板数据，无法真的写库。" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="tag">
        {label} · {i + 1} / {items.length}
      </p>
      <div className="hp">
        <i style={{ width: `${Math.round((hp / maxHp) * 100)}%` }} />
      </div>
      <div className="hplabel">
        <span>剩余 {Math.max(0, hp)} / {maxHp}</span>
        <span>{combo > 1 ? `连锁 ×${(1 + 0.15 * (combo - 1)).toFixed(2)}` : "无连锁"}</span>
      </div>

      <div className="qcard">
        <div className="word">{card.front}</div>
        <div className="sub">选择最接近的意思</div>
      </div>

      <button
        className="opt"
        disabled={busy || !!fb}
        onClick={() => answer(true)}
        style={{ minHeight: 52 }}
      >
        {card.back}
      </button>
      <button
        className="opt"
        disabled={busy || !!fb}
        onClick={() => answer(false)}
        style={{ minHeight: 52, color: "var(--muted)" }}
      >
        不认识 / 不确定
      </button>

      <div className="fb">{fb?.text}</div>

      {fb && (
        <button className="btn primary" onClick={() => setI(i + 1)}>
          {i + 1 < items.length ? "继续 ›" : "结算"}
        </button>
      )}

      <p className="tiny">
        只有两个按钮是刻意简化：真实版本是四选一，评分取 1–4。
        <GapChip id="encounter" />
      </p>
    </>
  );
}

// ---------------------------------------------------------------- 5. library

export function LibraryScreen({
  library,
  onOpen,
}: {
  library: Library;
  onOpen?: (cardId: string) => void;
}) {
  function tone(dust: number): string {
    const g = 185;
    const base = [59, 110, 165];
    const mix = base.map((c) => Math.round(c + (g - c) * dust));
    return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
  }

  return (
    <>
      <p className="tag">read only</p>
      <h1>知识书架</h1>
      <p className="lead">灰尘越厚，越快忘。点一本书看细节。</p>

      {library.shelves.map((shelf) => {
        const seen = shelf.cards.filter((c) => c.seen);
        const avg =
          shelf.cards.reduce((a, c) => a + c.dust, 0) / Math.max(1, shelf.cards.length);
        return (
          <div className="shelf" key={shelf.chapter}>
            <div className="cap">
              <span>
                第 {shelf.chapter} 章 · {seen.length}/{shelf.cards.length} 已上架
              </span>
              <span>平均灰尘 {avg.toFixed(2)}</span>
            </div>
            <div className="books">
              {shelf.cards.map((c) =>
                c.seen ? (
                  <button
                    key={c.card_id}
                    className="book"
                    title={c.front}
                    onClick={() => onOpen?.(c.card_id)}
                    style={{
                      height: 74 - Math.round(c.dust * 12),
                      background: tone(c.dust),
                    }}
                  />
                ) : (
                  <div key={c.card_id} className="book empty" />
                )
              )}
            </div>
          </div>
        );
      })}

      <p className="tiny">
        颜色与高度都只由 dust 决定，而 dust 来自后端的 1 − R。
        <GapChip id="library" />
      </p>
    </>
  );
}

// ---------------------------------------------------------------- 6. progress

export function ProgressScreen({ week }: { week: boolean[] }) {
  return (
    <>
      <p className="tag">weekly</p>
      <h1>进度</h1>

      <div className="panel">
        <div className="kv">
          <span>本周完成</span>
          <b>{week.filter(Boolean).length} / 5</b>
        </div>
        <div className="kv">
          <span>已接通的功能</span>
          <b>{GAP_COUNT.real} 项</b>
        </div>
        <div className="kv">
          <span>待完善</span>
          <b>
            {GAP_COUNT.mock + GAP_COUNT.todo} 项
          </b>
        </div>
      </div>

      <h2>本周复盘</h2>
      <div className="panel">
        <p style={{ fontSize: 12.5, lineHeight: 1.75, margin: 0, color: "var(--ink2)" }}>
          这一段应该由模型读一周的统计后生成，并且只能「提议」——你不点接受，计划不会变。
        </p>
        <p className="tiny">
          目前是占位文字。<GapChip id="weekly" />
        </p>
      </div>

      <h2>实验分组</h2>
      <div className="panel">
        <div className="kv">
          <span>分组</span>
          <b>elastic（默认）</b>
        </div>
        <div className="kv">
          <span>记录字段</span>
          <b>users.experiment_arm</b>
        </div>
      </div>
      <p className="tiny">
        两臂对照在数据库层已经预留，但还没有埋点与导出。<GapChip id="export" />
      </p>
    </>
  );
}
