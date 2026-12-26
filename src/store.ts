import { create } from "zustand";
import { start, type Action, type Game, type Size, type Rule } from "./game";
import { undoTarget, type Settings } from "./ai";
import { initialGame, timed, timeout, type Timer } from "./clock";
import { today, pack, unpack } from "./records";
import type { Entry } from "../archive";
export type Config = {
  ai?: Settings;
  size: Size;
  rule: Rule;
  komi: number;
  handicap: number;
  timer?: Timer;
  black?: string;
  white?: string;
};
const defaults: Config = { size: 19, rule: "中國", komi: 7.5, handicap: 0 };
function fresh(config: Config) {
  return {
    id: String(crypto.randomUUID()),
    date: today(),
    config,
    game: initialGame(
      start(config.size, config.rule, config.handicap),
      config.timer,
    ),
    elapsed: 0,
    since: performance.now(),
    paused: false,
  };
}
function initial() {
  try {
    const config =
      JSON.parse(localStorage.getItem("options") || "null") ?? defaults;
    if (![9, 13, 19].includes(config.size)) throw Error();
    return fresh({ ...config, timer: undefined });
  } catch {
    return fresh(defaults);
  }
}
export type Backend = Exclude<Settings["backend"], "custom">;
function preference(ai?: Settings): Backend {
  const value = localStorage.getItem("backend") ?? ai?.backend;
  return value === "cpu" || value === "gpu" ? value : "auto";
}
function remember(ai: Settings | undefined, current: Backend) {
  if (!ai || ai.backend === "custom") return current;
  localStorage.setItem("backend", ai.backend);
  return ai.backend;
}
function applyBackend(config: Config, backend: Backend) {
  if (!config.ai || config.ai.backend === "custom") return config;
  return { ...config, ai: { ...config.ai, backend } };
}
const first = initial();
const preferred = preference(first.config.ai);
type State = ReturnType<typeof fresh> & {
  backend: Backend;
  setBackend: (backend: Backend) => void;
  configure: (ai?: Settings) => void;
  newGame: (config: Config) => void;
  move: (a: Action, runtime?: import("./aiHistory").Runtime) => void;
  undo: () => void;
  tick: () => void;
  pause: (p: boolean) => void;
  load: (row: Entry) => void;
  confirm: (status: string, result: string) => void;
};
export function elapsed(s: State) {
  return (
    s.elapsed +
    (s.paused || s.game.status !== "對弈中" ? 0 : performance.now() - s.since)
  );
}
function transition(game: Game) {
  return { game, elapsed: 0, since: performance.now() };
}
export const useMatch = create<State>((set, get) => ({
  ...first,
  config: applyBackend(first.config, preferred),
  backend: preferred,
  setBackend(backend) {
    localStorage.setItem("backend", backend);
    set({ backend, config: applyBackend(get().config, backend) });
  },
  configure(ai) {
    const config = { ...get().config, ai };
    localStorage.setItem("options", JSON.stringify(config));
    set({
      config,
      backend: remember(ai, get().backend),
    });
  },
  newGame(config) {
    localStorage.setItem("options", JSON.stringify(config));
    set({
      ...fresh(config),
      backend: remember(config.ai, get().backend),
    });
  },
  load(row) {
    lastSaved = row.id;
    const restored = unpack(row);
    set({
      ...restored,
      config: applyBackend(restored.config, get().backend),
      since: performance.now(),
      paused: false,
    });
  },
  move(a, runtime) {
    const s = get();
    if (s.paused) return;
    const next = timed(s.game, a, elapsed(s), s.config.timer);
    const aiTurn = s.config.ai && { settings: s.config.ai, runtime };
    set(transition({ ...next, aiTurn }));
  },
  undo() {
    const s = get(),
      prior = undoTarget(s.game, s.config.ai?.color);
    if (prior) set(transition(prior));
  },
  confirm(status, result) {
    const game = get().game;
    if (game.status === "待計分")
      set(transition({ ...game, status, result, previous: game }));
  },
  tick() {
    const s = get();
    if (s.paused || !s.game.clocks || s.game.status !== "對弈中") return;
    const ended = timeout(s.game, elapsed(s));
    if (ended) set(transition(ended));
  },
  pause(p) {
    get().tick();
    const s = get();
    if (p !== s.paused)
      set({ paused: p, elapsed: elapsed(s), since: performance.now() });
  },
}));
let lastSaved = "";
export async function saveCheckpoint() {
  const s = useMatch.getState();
  if (
    !s.game.previous &&
    !s.game.moves &&
    !s.config.timer &&
    s.id !== lastSaved
  )
    return;
  lastSaved = s.id;
  const row = pack(s.id, s.date, s.game, s.config, elapsed(s));
  await window.archive.save(row);
}
export function checkpoint() {
  saveCheckpoint().catch((e) =>
    window.dispatchEvent(new CustomEvent("save-error", { detail: e.message })),
  );
}
useMatch.subscribe((s, prev) => {
  if (
    prev.game !== s.game ||
    s.config !== prev.config ||
    s.paused !== prev.paused
  )
    checkpoint();
});
window.addEventListener("pagehide", checkpoint);
