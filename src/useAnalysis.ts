import { candidateGrade, reviewLimits } from "./review";
import { useMatch } from "./store";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Job, Update } from "../analyzer";
import type { Game } from "./game";
import type { Position } from "./study";
import {
  queryFor,
  readAnalysis,
  trendJobs,
  type Candidate,
  type Frame,
} from "./analysis";

declare global {
  interface Window {
    analysis: {
      start: (job: Job) => Promise<void>;
      cancel: (id: string) => void;
      close: () => void;
      subscribe: (cb: (event: Update) => void) => () => void;
    };
  }
}
type Snapshot = { game: Game; frame?: Frame; status?: string; error?: string };
// 即時分析的結果保留到程式關閉。limit 是已跑完的搜尋上限
const frames = new Map<string, { frame: Frame; limit: number }>();
const rates = new Map<string, number>();
const keys = new WeakMap<Game, Map<string, string>>();
function keyOf(g: Game, komi: number, engine: Job["backend"]) {
  const scope = komi + (engine === "custom" ? "c" : "");
  let known = keys.get(g);
  if (!known) keys.set(g, (known = new Map()));
  let key = known.get(scope);
  if (!key)
    known.set(scope, (key = JSON.stringify([scope, queryFor(g, komi)])));
  return key;
}
export function forgetAnalysis() {
  frames.clear();
  rates.clear();
}
export function useAnalysis(
  game: Game,
  komi: number,
  node?: Position,
  suspended = false,
) {
  const [on, enable] = useState(false);
  const [panel, show] = useState(false);
  const [hint, ask] = useState<Game>();
  const [preset, pick] = useState("500");
  const [custom, adjust] = useState(200);
  const preferred = useMatch((s) => s.backend);
  const [ownEngine, choose] = useState(false);
  const backend: Job["backend"] = ownEngine ? "custom" : preferred;
  function setBackend(value: Job["backend"]) {
    choose(value === "custom");
    if (value !== "custom") useMatch.getState().setBackend(value);
  }
  const [metric, display] = useState<"rate" | "lead">("rate");
  const [preview, hover] = useState<{ game: Game; c: Candidate }>();
  const [attempt, retry] = useState(0);
  const [snapshot, set] = useState<Snapshot>();
  const [, redraw] = useState(0);
  const single = hint === game && !on;
  const limit = single ? 32 : preset === "custom" ? custom : Number(preset);
  const active = !suspended && (on || single);
  const data = snapshot?.game === game ? snapshot : undefined;
  const frame = data?.frame;
  const job = useMemo(
    () =>
      trendJobs(game, { has: (g) => rates.has(keyOf(g, komi, backend)) }, node),
    [game, node, komi, backend, attempt, active, single],
  );
  useEffect(() => {
    ask(undefined);
    hover(undefined);
  }, [game]);
  useEffect(() => {
    if (!panel) hover(undefined);
  }, [panel]);
  useEffect(() => {
    if (!active) {
      window.analysis.close();
      set(undefined);
      return;
    }
    if (
      !Number.isInteger(limit) ||
      limit < 0 ||
      limit > 1000000 ||
      (preset === "custom" && limit === 0)
    ) {
      set({ game, error: "請輸入 1 到 1,000,000 的整數" });
      return;
    }
    const key = keyOf(game, komi, backend);
    const saved = frames.get(key);
    const done =
      !!saved &&
      limit > 0 &&
      Math.max(saved.frame.visits, saved.limit) >= limit;
    const samples = single ? [] : job.samples;
    const shown = saved && {
      ...saved.frame,
      complete: done || saved.frame.complete,
    };
    set({ game, frame: shown, status: done ? "已儲存" : undefined });
    if (done && !samples.length) return;
    const id = crypto.randomUUID();
    let alive = true;
    const fail = (error: string) => {
      if (alive) set({ game, error });
    };
    const unsubscribe = window.analysis.subscribe((event) => {
      if (!alive || event.id !== id) return;
      if (event.error) return fail(event.error);
      if (event.status && !done)
        set((prev) => ({ game, frame: prev?.frame, status: event.status }));
      if (!event.data) return;
      if (event.sample !== undefined) {
        const target = job.positions.get(event.sample + job.start);
        if (target && Number.isFinite(event.data.rootInfo.winrate)) {
          rates.set(keyOf(target, komi, backend), event.data.rootInfo.winrate);
          redraw((i) => i + 1);
        }
        return;
      }
      try {
        const frame = readAnalysis(event.data, game);
        if (single && frame.complete) window.analysis.close();
        // 重新搜尋的次數超過已儲存結果後才取代
        const best = frames.get(key);
        if (best && frame.visits < best.frame.visits) return;
        frames.set(key, {
          frame,
          limit: frame.complete ? limit : (best?.limit ?? 0),
        });
        rates.set(key, frame.black);
        set((prev) => ({ ...prev, game, frame }));
      } catch (e) {
        fail((e as Error).message);
        window.analysis.cancel(id);
      }
    });
    window.analysis
      .start({
        id,
        backend,
        // 主局面已有結果時只需補曲線取樣
        limit: done ? 1 : limit,
        query: queryFor(game, komi),
        samples,
      })
      .catch((e) => fail(e.message));
    return () => {
      alive = false;
      unsubscribe();
      window.analysis.cancel(id);
    };
  }, [active, game, job, komi, limit, backend, attempt, single, preset]);
  const curve = [...job.positions].reverse().flatMap(([move, g]) => {
    const black = rates.get(keyOf(g, komi, backend));
    return black === undefined ? [] : [{ move, black }];
  });
  function toggle() {
    enable(!on);
    ask(undefined);
    hover(undefined);
  }
  const candidates = active
    ? (frame?.candidates.slice(0, single ? 1 : 5) ?? [])
    : [];
  const limits = useMemo(reviewLimits, [suspended]);
  const leads = candidates.map((c) => c.lead);
  const grades = candidates.map((_, i) => candidateGrade(leads, i, limits));
  return {
    grades,
    on,
    panel,
    show,
    toggle,
    backend,
    setBackend,
    preset,
    pick,
    custom,
    adjust,
    metric,
    display,
    frame,
    candidates,
    curve,
    status: data?.status,
    error: data?.error,
    single,
    hint: () => {
      if (on) {
        show(true);
      } else ask(single ? undefined : game);
    },
    retry: () => {
      window.analysis.close();
      retry((i) => i + 1);
    },
    preview: active && preview?.game === game ? preview.c : undefined,
    hover: (c?: Candidate) => hover(c ? { game, c } : undefined),
  };
}
export type Analysis = ReturnType<typeof useAnalysis>;
