import { expect, test } from "vitest";
import { Study } from "./study";
import { queryFor } from "./analysis";
test("研究分析保留黑白擺棋、行棋順序、虛手、規則及貼目", () => {
  const s = new Study("(;SZ[9]KM[0.5]RU[Japanese]AB[aa]AW[ii]PL[W];W[];B[bc])");
  s.jump(Infinity);
  expect(queryFor(s.current.game, 0.5)).toMatchObject({
    initialStones: [
      ["B", "A9"],
      ["W", "J1"],
    ],
    initialPlayer: "W",
    moves: [
      ["W", "pass"],
      ["B", "B7"],
    ],
    rules: "japanese",
    komi: 0.5,
    boardXSize: 9,
    boardYSize: 9,
  });
});
import { readAnalysis, variation } from "./analysis";
import { start, play, type Game } from "./game";
test("固定黑方視角，白先候選轉為白方勝率與目差，順序以引擎為準，預覽不改原局", () => {
  const g = play(start(9), 0);
  const packet = {
    isDuringSearch: true,
    rootInfo: { visits: 23, winrate: 0.25, scoreLead: -4 },
    moveInfos: [
      {
        order: 1,
        move: "pass",
        pv: ["pass"],
        visits: 2,
        winrate: 0.5,
        scoreLead: 0,
      },
      {
        order: 0,
        move: "D4",
        pv: ["D4", "D5"],
        visits: 20,
        winrate: 0.2,
        scoreLead: -5,
      },
    ],
    ownership: Array(81).fill(0.8),
  };
  const frame = readAnalysis(packet, g);
  expect(frame.black).toBe(0.25);
  expect(frame.candidates[0]).toMatchObject({ point: 48, rate: 0.8, lead: 5 });
  expect(frame.ownership[0]).toBe(0.8);
  const preview = variation(g, frame.candidates[0]);
  expect(preview.board[48]).toBe(2);
  expect(preview.board[39]).toBe(1);
  expect(g.board[48]).toBe(0);
});
import { Analyzer } from "../analyzer";
import { resolve } from "node:path";
test.runIf(process.platform === "win32")(
  "真實引擎串流可中止並換局，候選與地盤只對應新局面",
  async () => {
    const engine = new Analyzer(resolve("engines"), process.cwd());
    const first = start(9),
      second = play(start(13), 1);
    try {
      const seen: string[] = [];
      await new Promise<void>((done, fail) => {
        engine.start(
          {
            id: "a",
            query: queryFor(first, 7.5),
            limit: 0,
            backend: "cpu",
            samples: [],
          },
          {},
          (event) => {
            if (event.error) return fail(Error(event.error));
            if (!event.data) return;
            seen.push(event.id);
            engine.start(
              {
                id: "b",
                query: queryFor(second, 7.5),
                limit: 12,
                backend: "cpu",
                samples: [0],
              },
              {},
              (msg) => {
                try {
                  if (msg.error) throw Error(msg.error);
                  if (!msg.data) return;
                  seen.push(msg.id);
                  if (msg.sample !== undefined) {
                    expect(msg.sample).toBe(0);
                    return;
                  }
                  const frame = readAnalysis(msg.data, second);
                  if (!frame.complete) return;
                  expect(frame.ownership.length).toBe(169);
                  expect(frame.candidates.length).toBeGreaterThan(0);
                  expect(frame.visits).toBeGreaterThanOrEqual(12);
                  done();
                } catch (e) {
                  fail(e);
                }
              },
            );
          },
        );
      });
      expect(seen.filter((id) => id === "a")).toHaveLength(1);
    } finally {
      engine.close();
    }
  },
  40000,
);
import { trendJobs } from "./analysis";
test("勝率歷史沿目前分支取樣，只請求尚未分析且可回溯的手數", () => {
  const s = new Study("(;SZ[9];B[aa](;W[ab])(;W[bb];B[cc]))");
  const sibling = s.root.children[0].children[0];
  s.current = sibling.parent!.children[1].children[0];
  const history = new WeakMap<Game, number>();
  history.set(sibling.game, 0.8);
  history.set(s.root.game, 0.2);
  const view = trendJobs(s.current.game, history, s.current);
  expect(view.samples).toEqual([1, 2]);
  expect(view.positions.get(2)).toBe(s.current.parent!.game);
  expect(view.positions.get(0)).toBe(s.root.game);
});
