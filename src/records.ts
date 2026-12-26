import { matchRecord, type Study } from "./study";
import type { Game } from "./game";
import type { Config } from "./store";
import type { Entry, Listing } from "../archive";
import type { AnalysisQuery, Packet } from "./analysis";
declare global {
  interface Window {
    archive: {
      save: (row: Entry) => Promise<void>;
      list: (name: string, date: string, result: string) => Promise<Listing[]>;
      get: (id: string) => Promise<Entry>;
      find: (sgf: string) => Promise<string | undefined>;
      review: (line: string) => Promise<string | undefined>;
      saveReview: (line: string, data: string) => Promise<void>;
      evaluate: (
        id: string,
        q: AnalysisQuery,
        visits: number,
        backend: import("./store").Backend,
        options?: { maxTime?: number; minCacheVisits?: number },
      ) => Promise<{ packet: Packet; cached: boolean; status?: string }>;
      subscribe: (
        cb: (update: { id: string; status: string }) => void,
      ) => () => void;
      cancel: (id: string) => void;
    };
  }
}
export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function metadata(config: Config, date: string) {
  return {
    DT: [date],
    PB: [config.black || "黑棋"],
    PW: [config.white || "白棋"],
  };
}
export function pack(
  id: string,
  date: string,
  game: Game,
  config: Config,
  elapsed = 0,
): Entry {
  const { props, sgf } = matchRecord(
    game,
    config.komi,
    config.ai?.color,
    metadata(config, date),
  );
  const history = [];
  for (let g: Game | undefined = game; g; g = g.previous) {
    const { previous, ...data } = g;
    history.push(data);
  }
  return {
    id,
    date,
    black: props.PB[0],
    white: props.PW[0],
    moves: game.moves,
    result: props.RE?.[0] ?? "",
    sgf,
    snapshot: JSON.stringify({ config, history, elapsed }),
  };
}
export function unpack(row: Entry) {
  const { config, history, elapsed } = JSON.parse(row.snapshot) as {
    config: Config;
    history: Game[];
    elapsed: number;
  };
  let game = history.pop()!;
  while (history.length) game = { ...history.pop()!, previous: game };
  return { game, config, id: row.id, date: row.date, elapsed };
}
export function studyEntry(study: Study, id: string): Entry {
  const p = study.root.props;
  let tail = study.root;
  while (tail.children.length) tail = tail.children[0];
  return {
    id,
    date: p.DT?.[0] || today(),
    black: p.PB?.[0] || "黑棋",
    white: p.PW?.[0] || "白棋",
    moves: tail.game.moves,
    result: p.RE?.[0] ?? "",
    sgf: study.save(),
    snapshot: "",
  };
}
