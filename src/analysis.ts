import { play, type Game } from "./game";
import { coordinate } from "./coordinates";
import { requestFor, reply } from "./ai";

export function queryFor(game: Game, komi: number) {
  const q = requestFor(game, komi);
  let root = game;
  while (root.previous) root = root.previous;
  return {
    boardXSize: q.size,
    boardYSize: q.size,
    komi,
    rules: q.rule === "日本" ? "japanese" : "chinese-ogs",
    initialPlayer: root.turn === 1 ? "B" : "W",
    initialStones: root.board.flatMap((v, p) =>
      v ? [[v === 1 ? "B" : "W", coordinate(p, q.size)]] : [],
    ),
    moves: q.moves.map((m) => m.split(" ")),
  };
}
export type AnalysisQuery = ReturnType<typeof queryFor>;
type Score = { winrate: number; scoreLead: number; visits: number };
export type Packet = {
  rootInfo: Score;
  moveInfos: (Score & { move: string; order: number; pv: string[] })[];
  isDuringSearch: boolean;
  ownership?: number[];
};
export type Candidate = {
  point: number | "pass";
  rate: number;
  lead: number;
  visits: number;
  line: (number | "pass")[];
};
export function readAnalysis(packet: Packet, g: Game) {
  const point = (s: string) => {
    const p = reply(s, g.size);
    if (p !== "pass" && typeof p !== "number") throw Error("候選座標錯誤");
    return p;
  };
  const root = packet.rootInfo;
  if (!Number.isFinite(root.winrate) || !Number.isFinite(root.scoreLead))
    throw Error("引擎缺少局勢資料");
  const candidates: Candidate[] = [];
  for (const m of [...packet.moveInfos].sort((a, b) => a.order - b.order)) {
    const p = point(m.move);
    try {
      play(g, p);
    } catch {
      continue;
    }
    candidates.push({
      point: p,
      rate: g.turn === 1 ? m.winrate : 1 - m.winrate,
      lead: g.turn === 1 ? m.scoreLead : -m.scoreLead,
      visits: m.visits,
      line: (m.pv?.length ? m.pv : [m.move]).slice(0, 12).map(point),
    });
    if (candidates.length === 5) break;
  }
  return {
    black: root.winrate,
    lead: root.scoreLead,
    visits: root.visits,
    complete: !packet.isDuringSearch,
    candidates,
    ownership:
      packet.ownership?.length === g.board.length ? packet.ownership : [],
  };
}
export type Frame = ReturnType<typeof readAnalysis>;
export function variation(game: Game, c: Candidate) {
  let temp = game;
  for (const p of c.line) {
    try {
      temp = play(temp, p);
    } catch {
      break;
    }
  }
  return temp;
}
import type { Position } from "./study";
export function trendJobs(
  game: Game,
  history: Pick<WeakMap<Game, number>, "has">,
  node?: Position,
) {
  const positions = new Map<number, Game>();
  let g: Game | undefined = game;
  while (g) {
    if (!positions.has(g.moves)) positions.set(g.moves, g);
    if (!g.previous) break;
    if (node) node = node.parent;
    g = node?.game ?? g.previous;
  }
  const start = g?.moves ?? 0;
  const missing = [...positions.keys()]
    .reverse()
    .filter((i) => i < game.moves && !history.has(positions.get(i)!));
  const selected =
    missing.length <= 16
      ? missing
      : Array.from(
          { length: 16 },
          (_, i) => missing[Math.round((i * (missing.length - 1)) / 15)],
        );
  return { positions, start, samples: selected.map((n) => n - start) };
}
