import { useEffect, useMemo, useRef, useState } from "react";
import { useMatch } from "./store";
import { queryFor } from "./analysis";
import { chain, estimate } from "./scoring";
import type { Game } from "./game";

const levels = { 寬鬆: 0.3, 標準: 0.5, 嚴格: 0.7 };
type Level = keyof typeof levels;
type Reply = {
  game: Game;
  komi: number;
  ownership?: number[];
  error?: string;
};

export function useEstimate(
  g: Game,
  komi: number,
  blocked: boolean,
  liveActive = false,
  liveOwnership?: number[],
) {
  const backend = useMatch((s) => s.backend);
  const [on, enable] = useState(false);
  const [level, choose] = useState<Level>(() =>
    localStorage.strictness in levels ? localStorage.strictness : "標準",
  );
  const [reply, set] = useState<Reply>();
  const [toggled, mark] = useState<number[]>([]);
  const id = useRef("");
  const active = on && !blocked;
  // 開啟期間沿用同一識別碼，換手時不必重啟引擎
  useEffect(() => {
    if (!active) return;
    const session = (id.current = crypto.randomUUID());
    return () => window.archive.cancel(session);
  }, [active]);
  useEffect(() => {
    mark([]);
  }, [active, g, komi]);
  // 即時分析進行中直接沿用已算出的地盤，並同步留存供關閉分析時續用
  useEffect(() => {
    if (active && liveActive && liveOwnership)
      set({ game: g, komi, ownership: liveOwnership });
  }, [active, liveActive, liveOwnership, g, komi]);
  useEffect(() => {
    if (!active || liveActive) return;
    if (reply?.game === g && reply.komi === komi && reply.ownership) return;
    let current = true;
    window.archive
      .evaluate(id.current, queryFor(g, komi), 50, backend, {
        maxTime: 0.55,
        minCacheVisits: 20,
      })
      .then(({ packet }) => {
        if (!packet.ownership) throw Error("引擎缺少地盤資料");
        if (current) set({ game: g, komi, ownership: packet.ownership });
      })
      .catch((e) => current && set({ game: g, komi, error: e.message }));
    return () => {
      current = false;
    };
  }, [active, liveActive, g, komi, backend]);
  const ownership =
    active && liveActive && liveOwnership
      ? liveOwnership
      : active && reply?.game === g && reply.komi === komi
        ? reply.ownership
        : undefined;
  const error =
    active && !liveActive && reply?.game === g && reply.komi === komi
      ? reply.error
      : undefined;
  const result = useMemo(
    () =>
      ownership
        ? estimate(g, komi, ownership, levels[level], toggled)
        : undefined,
    [g, ownership, komi, level, toggled],
  );
  return {
    on,
    active,
    level,
    result,
    error,
    rule: g.rule,
    komi,
    toggle: () => enable(!on),
    close: () => enable(false),
    pick(next: Level) {
      localStorage.strictness = next;
      choose(next);
    },
    // 點棋子切換整串死活，回傳是否已處理
    flip(p: number) {
      if (!result || !g.board[p]) return false;
      const group = chain(g, p);
      const dead = result.dead.includes(p);
      const next = new Set(toggled);
      for (const i of group)
        if (result.dead.includes(i) === dead) {
          if (next.has(i)) next.delete(i);
          else next.add(i);
        }
      mark([...next]);
      return true;
    },
    overlay: result?.owner.map((c) => (c === 1 ? 1 : c === 2 ? -1 : 0)),
    dead: result?.dead,
  };
}

type Estimate = ReturnType<typeof useEstimate>;

// 只顯示領先目數，雙方明細放在滑鼠提示
export function EstimateResult({ e }: { e: Estimate }) {
  // 換手重算時沿用上一次的數字並調淡，避免閃動
  const last = useRef(e.result);
  useEffect(() => {
    if (e.result) last.current = e.result;
  }, [e.result]);
  const r = e.error ? undefined : (e.result ?? last.current);
  const lead = r ? r.black - r.white : 0;
  const unit = e.rule === "中國" ? "子" : "提子";
  const detail =
    r &&
    `黑 ${r.black} 目: 地 ${r.territory[1]} ＋ ${unit} ${r.extra[1]}\n` +
      `白 ${r.white} 目: 地 ${r.territory[2]} ＋ ${unit} ${r.extra[2]} ＋ 貼 ${e.komi}`;
  return (
    <strong
      className="estimate-result"
      aria-label="形勢判斷結果"
      aria-busy={!e.result && !e.error}
      title={e.error ?? detail}
    >
      {e.error
        ? "無法判斷"
        : !r
          ? "判斷中…"
          : lead
            ? (lead > 0 ? "黑" : "白") + "領先 " + Math.abs(lead) + " 目"
            : "雙方持平"}
    </strong>
  );
}

export function EstimatePanel({ e }: { e: Estimate }) {
  return (
    <section className="estimate" aria-label="形勢判斷">
      <EstimateResult e={e} />
      <div className="levels" role="group" aria-label="判定鬆緊">
        {(Object.keys(levels) as Level[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={e.level === name}
            onClick={() => e.pick(name)}
          >
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}
