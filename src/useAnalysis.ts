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
  const [territory, shade] = useState(false);
  const [metric, display] = useState<"rate" | "lead">("rate");
  const [preview, hover] = useState<{ game: Game; c: Candidate }>();
  const [attempt, retry] = useState(0);
  const [snapshot, set] = useState<Snapshot>();
  const [, redraw] = useState(0);
  const history = useRef(new WeakMap<Game, number>());
  const single = hint === game && !on;
  const limit = single ? 32 : preset === "custom" ? custom : Number(preset);
  const active = !suspended && (on || single);
  const data = snapshot?.game === game ? snapshot : undefined;
  const frame = data?.frame;
  const job = useMemo(
    () =>
      active && !single
        ? trendJobs(game, history.current, node)
        : { positions: new Map<number, Game>(), samples: [], start: 0 },
    [game, node, attempt, active, single],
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
    const id = crypto.randomUUID();
    let alive = true;
    set({ game });
    const fail = (error: string) => {
      if (alive) set({ game, error });
    };
    const unsubscribe = window.analysis.subscribe((event) => {
      if (!alive || event.id !== id) return;
      if (event.error) return fail(event.error);
      if (event.status) set({ game, status: event.status });
      if (!event.data) return;
      if (event.sample !== undefined) {
        const target = job.positions.get(event.sample + job.start);
        if (target && Number.isFinite(event.data.rootInfo.winrate)) {
          history.current.set(target, event.data.rootInfo.winrate);
          redraw((i) => i + 1);
        }
        return;
      }
      try {
        const frame = readAnalysis(event.data, game);
        history.current.set(game, frame.black);
        if (single && frame.complete) window.analysis.close();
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
        limit,
        query: queryFor(game, komi),
        samples: single ? [] : job.samples,
      })
      .catch((e) => fail(e.message));
    return () => {
      alive = false;
      unsubscribe();
      window.analysis.cancel(id);
    };
  }, [active, game, job, komi, limit, backend, attempt, single, preset]);
  const curve = [...job.positions].reverse().flatMap(([move, g]) => {
    const black = history.current.get(g);
    return black === undefined ? [] : [{ move, black }];
  });
  function toggle() {
    enable(!on);
    show(!on);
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
    territory,
    shade,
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
