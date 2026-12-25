import type { Game, Color, Action } from "./game";
import { letters, coordinate } from "./coordinates";
export type Settings = {
  color: Color;
  backend: "auto" | "cpu" | "gpu" | "custom";
  rank: string;
  visits: number;
  seconds: number;
  threads: number;
};
export const defaultAI: Settings = {
  color: 2,
  backend: "auto",
  rank: "5k",
  visits: 40,
  seconds: 3,
  threads: 2,
};
export function requestFor(game: Game, komi: number) {
  const { size, rule } = game;
  let g = game;
  const moves: string[] = [];
  const color = (c: Color) => (c === 1 ? "B" : "W");
  while (g.previous) {
    if (g.previous.moves !== g.moves)
      moves.push(
        color(g.previous.turn) +
          " " +
          (typeof g.last === "number" ? coordinate(g.last, size) : "pass"),
      );
    g = g.previous;
  }
  const initial = g.board.flatMap((v, i) => (v ? [coordinate(i, size)] : []));
  return {
    size,
    rule,
    komi,
    initial,
    moves: moves.reverse(),
    turn: color(game.turn),
  };
}
export type Query = ReturnType<typeof requestFor>;
export function reply(raw: string, size: number): Action {
  const v = raw.trim().toUpperCase();
  if (v === "PASS") return "pass";
  if (v === "RESIGN") return "resign";
  const x = letters.indexOf(v[0]),
    y = size - Number(v.slice(1));
  if (
    !/^[A-HJ-T][1-9][0-9]?$/.test(v) ||
    x < 0 ||
    x >= size ||
    y < 0 ||
    y >= size
  )
    throw Error("引擎傳回無效座標：" + v);
  return y * size + x;
}
export function undoTarget(g: Game, ai?: Color) {
  let target = g.previous;
  if (ai) while (target?.turn === ai) target = target.previous;
  return target;
}
