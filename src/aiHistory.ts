import type { Settings } from "./ai";
import type { Game } from "./game";

export type Runtime = {
  backend: "CPU" | "OpenCL" | "Metal" | "自訂";
  version: string;
  model: string;
};
export type AITurn = { settings: Settings; runtime?: Runtime };
export type Segment = AITurn & { from: number };

export function rankName(rank: string) {
  if (!rank) return "進階搜尋";
  return rank.slice(0, -1) + (rank.endsWith("k") ? " 級" : " 段");
}

// 沿實戰主線重建，悔棋後不保留已撤回的設定。
export function aiHistory(game: Game, current?: Settings) {
  const turns: Segment[] = [];
  for (let g = game; g.previous; g = g.previous) {
    if (g.aiTurn && (g.moves !== g.previous.moves || g.status.includes("認輸")))
      turns.push({ from: g.previous.moves + 1, ...g.aiTurn });
  }
  const history: Segment[] = [];
  function append(turn: Segment) {
    const prev = history.at(-1);
    if (
      prev &&
      JSON.stringify(prev.settings) === JSON.stringify(turn.settings)
    ) {
      if (!turn.runtime) return;
      if (!prev.runtime) {
        prev.runtime = turn.runtime;
        return;
      }
      if (JSON.stringify(prev.runtime) === JSON.stringify(turn.runtime)) return;
    }
    history.push(turn);
  }
  turns.reverse().forEach(append);
  if (current && (!history.length || game.status === "對弈中"))
    append({ from: history.length ? game.moves + 1 : 1, settings: current });
  return history;
}

// 匯入的 SGF 可能含有其他軟體寫入的同名屬性。
export function readHistory(raw?: string): Segment[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || data.length > 10001) return [];
    return data.every(
      ({ from, settings: s, runtime: r }, i) =>
        Number.isSafeInteger(from) &&
        from > (i ? data[i - 1].from : 0) &&
        (s.color === 1 || s.color === 2) &&
        ["auto", "gpu", "cpu", "custom"].includes(s.backend) &&
        typeof s.rank === "string" &&
        /^(?:[1-9]d|[1-9]k|1[0-9]k|20k)?$/.test(s.rank) &&
        [s.visits, s.seconds, s.threads].every(
          (n) => Number.isFinite(n) && n > 0,
        ) &&
        (!r ||
          (["CPU", "OpenCL", "Metal", "自訂"].includes(r.backend) &&
            typeof r.version === "string" &&
            typeof r.model === "string")),
    )
      ? data
      : [];
  } catch {
    return [];
  }
}
