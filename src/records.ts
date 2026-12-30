import { aiHistory } from "./aiHistory";
import type { Props } from "./sgf";
import { matchRecord, type Study } from "./study";
import type { Game } from "./game";
import type { Config } from "./store";
import type { Entry, Listing, Source } from "../archive";
import type { AnalysisQuery, Packet } from "./analysis";
declare global {
  interface Window {
    archive: {
      save: (row: Entry) => Promise<void>;
      list: (
        name: string,
        date: string,
        result: string,
        sources?: Source[],
      ) => Promise<Listing[]>;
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
export function metadata(config: Config, date: string, game: Game): Props {
  const history = aiHistory(game, config.ai);
  const props: Props = {
    DT: [date],
    PB: [config.black || "黑棋"],
    PW: [config.white || "白棋"],
  };
  if (history.length) props.IGOAI = [JSON.stringify(history)];
  return props;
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
    metadata(config, date, game),
  );
  const history = [];
  for (let g: Game | undefined = game; g; g = g.previous) {
    const { previous, ...data } = g;
    history.push(data);
  }
  return {
    id,
    date,
    ai: props.IGOAI?.[0] ?? "",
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
  // 舊版僅在快照留下設定，續弈前先保留，避免被全域後端偏好覆蓋。
  if (config.ai && game.moves && !game.aiTurn) {
    for (let g = game; g.previous; g = g.previous)
      if (g.moves !== g.previous.moves) g.aiTurn = { settings: config.ai };
  }
  return { game, config, id: row.id, date: row.date, elapsed };
}
export function studyEntry(study: Study, id: string): Entry {
  const p = study.root.props;
  let tail = study.root;
  while (tail.children.length) tail = tail.children[0];
  return {
    id,
    date: p.DT?.[0] || today(),
    ai: p.IGOAI?.[0] ?? "",
    black: p.PB?.[0] || "黑棋",
    white: p.PW?.[0] || "白棋",
    moves: tail.game.moves,
    result: p.RE?.[0] ?? "",
    sgf: study.save(),
    snapshot: "",
  };
}
