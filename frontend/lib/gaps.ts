// The gap registry.
//
// One list, three audiences:
//   1. the interface renders a chip wherever something is not finished;
//   2. the gap panel lists everything, grouped by status and owner;
//   3. docs/TODO.md is generated from the same list.
//
// Status meaning
//   real  implemented and working end to end
//   mock  the interface is real, the data behind it is not
//   todo  not started; the screen may show a placeholder
//
// Owner meaning (from Section 7.7 of the initial report)
//   A  backend and algorithm
//   B  AI gateway and evaluation
//   C  PWA and gamification

export type GapStatus = "real" | "mock" | "todo";
export type Owner = "A" | "B" | "C";

export type Gap = {
  id: string;
  title: string;
  status: GapStatus;
  owner: Owner;
  note: string;
  link?: string;
};

export const OWNERS: Record<Owner, string> = {
  A: "后端与算法",
  B: "AI 网关与评估",
  C: "PWA 与游戏化",
};

export const GAPS: Gap[] = [
  // ---- real ----
  {
    id: "memory",
    title: "记忆模型 R(t) = 0.9^(t/S)",
    status: "real",
    owner: "A",
    note: "稳定度、难度、可提取率、尘灰全部在服务端计算，客户端只渲染。",
    link: "backend/app/core/memory.py",
  },
  {
    id: "scheduler",
    title: "每日排程器",
    status: "real",
    owner: "A",
    note: "先排最该忘的复习，再按课程顺序补新词，新词每日上限 10。",
    link: "backend/app/core/scheduler.py",
  },
  {
    id: "review-api",
    title: "复习写入与幂等",
    status: "real",
    owner: "A",
    note: "POST /review 带 idempotency_key，网络重试不会重复计分。",
    link: "backend/app/main.py",
  },
  {
    id: "library",
    title: "书架与灰尘",
    status: "real",
    owner: "C",
    note: "灰尘 = 1 − R，颜色与高度都由这个数决定。",
    link: "frontend/components/screens.tsx",
  },
  {
    id: "encounter",
    title: "遭遇与伤害显示",
    status: "real",
    owner: "C",
    note: "伤害只是巩固程度的单调投影，上限为对手血量的 40%。",
    link: "frontend/components/screens.tsx",
  },

  // ---- mock ----
  {
    id: "goal-parser",
    title: "目标解析",
    status: "mock",
    owner: "B",
    note: "现在用固定模板。要做：LLM + JSON Schema 校验 + 两次重试 + 模板降级。",
    link: "backend/app/main.py（create_goal）",
  },
  {
    id: "compiler",
    title: "课程编译",
    status: "mock",
    owner: "B",
    note: "现在返回内置 40 词。要做：两阶段编译，先章节骨架，再后台展开卡片。",
  },
  {
    id: "contract",
    title: "契约生成",
    status: "mock",
    owner: "B",
    note: "数字由模板算出。要做：接可行性算术，把覆盖率摊给用户看。",
  },

  // ---- todo ----
  {
    id: "auth",
    title: "账号与一次性验证码登录",
    status: "todo",
    owner: "A",
    note: "还没有身份层。users 表已预留 email_hash、timezone、experiment_arm。",
    link: "db/schema.sql",
  },
  {
    id: "postgres",
    title: "把内存存储换成 PostgreSQL",
    status: "todo",
    owner: "A",
    note: "app/main.py 里的 Store 类需要换成 SQLAlchemy 模型，其余不动。",
    link: "backend/app/main.py",
  },
  {
    id: "offline",
    title: "离线队列（IndexedDB）",
    status: "todo",
    owner: "C",
    note: "iOS 没有后台同步，且七天不打开会清缓存。要做：断网时排队，回到前台批次补传。",
    link: "frontend/public/sw.js",
  },
  {
    id: "weekly",
    title: "每周复盘",
    status: "todo",
    owner: "B",
    note: "要一段人话 + 一个调整建议，且只有用户点接受才生效。",
  },
  {
    id: "feasibility",
    title: "可行性谈判界面",
    status: "todo",
    owner: "C",
    note: "后端已算好覆盖率与三个选项，前端还缺那一屏。",
  },
  {
    id: "rules",
    title: "自订承诺规则与兑换券",
    status: "todo",
    owner: "C",
    note: "IF-THEN 条件 + 兑换记录。Release 2，两张表已建。",
    link: "db/schema.sql",
  },
  {
    id: "ingest",
    title: "上传材料（PDF）",
    status: "todo",
    owner: "B",
    note: "只接受有文字层的 PDF，页数上限 30，抽取要保留页码出处。",
  },
  {
    id: "telemetry",
    title: "模型调用遥测",
    status: "todo",
    owner: "B",
    note: "每次调用记录用途、耗时、token，用来算报告里的能耗数字。",
    link: "db/schema.sql（llm_telemetry_logs）",
  },
  {
    id: "export",
    title: "评估数据导出",
    status: "todo",
    owner: "B",
    note: "完成率、留存率、恢复率，实验结束要能一键导出 CSV。",
  },
  {
    id: "i18n",
    title: "中英双语界面",
    status: "todo",
    owner: "C",
    note: "文案现在写死在组件里。要做：语言包 + 界面语言与学习语言分开。",
  },
];

export const GAP_COUNT = {
  real: GAPS.filter((g) => g.status === "real").length,
  mock: GAPS.filter((g) => g.status === "mock").length,
  todo: GAPS.filter((g) => g.status === "todo").length,
};

export function gapById(id: string): Gap | undefined {
  return GAPS.find((g) => g.id === id);
}
