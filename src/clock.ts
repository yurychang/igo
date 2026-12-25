export type Timer = {
  mode: "byo" | "fischer";
  main: number;
  seconds: number;
  periods: number;
};
export function begin(t: Timer) {
  const duration = t.seconds * 1000;
  return {
    main: t.main * 1000,
    duration,
    remaining: duration,
    periods: t.mode === "byo" ? t.periods : 0,
    lost: false,
  };
}
export type Clock = ReturnType<typeof begin>;
export function debit(clock: Clock, elapsed: number) {
  const c = { ...clock };
  const spent = Math.max(0, elapsed);
  c.main = Math.max(0, c.main - spent);
  if (c.main > 0) return c;
  c.remaining -= spent - clock.main;
  while (c.remaining <= 0 && c.periods > 0) {
    c.periods--;
    if (c.periods) c.remaining += c.duration;
  }
  c.lost = c.periods === 0;
  return c;
}
export function finish(c: Clock, t: Timer) {
  return {
    ...c,
    main: c.main + (t.mode === "fischer" ? t.seconds * 1000 : 0),
    remaining: c.duration,
  };
}
import { play, type Game, type Action } from "./game";
export function initialGame(g: Game, t?: Timer): Game {
  return t ? { ...g, clocks: { 1: begin(t), 2: begin(t) } } : g;
}
export function elapsedGame(g: Game, ms: number): Game {
  if (!g.clocks || g.status !== "對弈中") return g;
  const c = debit(g.clocks[g.turn], ms);
  const current = { ...g, clocks: { ...g.clocks, [g.turn]: c } };
  return c.lost
    ? {
        ...current,
        status: g.turn === 1 ? "白勝（黑超時）" : "黑勝（白超時）",
        result: g.turn === 1 ? "W+T" : "B+T",
        previous: g,
      }
    : current;
}
export function timeout(g: Game, ms: number) {
  const current = elapsedGame(g, ms);
  return current.result ? current : undefined;
}
export function timed(g: Game, a: Action, ms: number, t?: Timer): Game {
  if (!t || !g.clocks || g.status !== "對弈中") return play(g, a);
  const now = elapsedGame(g, ms);
  if (now.result) return now;
  const next = play(g, a);
  const left = now.clocks![g.turn];
  return {
    ...next,
    clocks: {
      ...g.clocks,
      [g.turn]: next.moves > g.moves ? finish(left, t) : left,
    },
  };
}
