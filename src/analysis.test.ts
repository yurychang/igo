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
const hasEngines = ["win32", "darwin"].includes(process.platform);
test.runIf(hasEngines)(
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
import { suggestDead, score } from "./scoring";
import { performance } from "node:perf_hooks";
function runAnalysisOnce(
  engine: Analyzer,
  id: string,
  g: Game,
  komi: number,
  limit: number,
  maxTime?: number,
) {
  return new Promise<{ ownership: number[]; visits: number; ms: number }>(
    (done, fail) => {
      const t0 = performance.now();
      engine.start(
        {
          id,
          query: queryFor(g, komi),
          limit,
          maxTime,
          stream: false,
          backend: "cpu",
          samples: [],
        },
        {},
        (e) => {
          if (e.error) return fail(Error(e.error));
          if (!e.data || e.data.isDuringSearch) return;
          done({
            ownership: e.data.ownership ?? [],
            visits: e.data.rootInfo.visits,
            ms: performance.now() - t0,
          });
        },
      );
    },
  );
}
function deadCornerEndgame() {
  // 9 路終局含角部死白三子 (B9=1, A8=9, B8=10) 與活白二眼群
  const end = start(9, "日本");
  const rows = [
    ".O.XO....",
    "OO.XO....",
    "XXXXO....",
    "....O....",
    "XXXXO....",
    "OOXXO....",
    ".O.XO..X.",
    "OOXXO....",
    ".O.XO....",
  ];
  rows.forEach((line, y) => {
    for (let x = 0; x < 9; x++)
      end.board[y * 9 + x] = line[x] === "X" ? 1 : line[x] === "O" ? 2 : 0;
  });
  return end;
}
test.runIf(hasEngines)(
  "常駐引擎下形勢判斷與終局點目可正確回傳地盤並判定死子",
  async () => {
    const engine = new Analyzer(resolve("engines"), process.cwd());
    try {
      let mid = start(19);
      for (const p of [60, 72, 288, 300, 97, 290]) mid = play(mid, p);
      // 固定搜尋次數，確保 CI 低核心虛擬機也能穩定驗證地盤與死子正確率
      const est = await runAnalysisOnce(engine, "est19", mid, 7.5, 16);
      expect(est.ownership).toHaveLength(361);
      expect(est.visits).toBeGreaterThanOrEqual(16);

      const end = deadCornerEndgame();
      const cnt = await runAnalysisOnce(engine, "count9", end, 6.5, 24);
      expect(cnt.ownership).toHaveLength(81);
      const dead = suggestDead(end, cnt.ownership, 0.6).sort((a, b) => a - b);
      expect(dead).toEqual([1, 9, 10]);
      const tallied = score(end, 6.5, dead, []);
      expect(tallied.territory[1]).toBeGreaterThan(0);
      expect(tallied.territory[2]).toBeGreaterThan(0);
    } finally {
      engine.close();
    }
  },
  40000,
);
test.runIf(
  hasEngines &&
    (!process.env.CI || process.env.IGO_TEST_PERF === "1"),
)(
  "本機常駐引擎下形勢判斷與終局點目於 1 秒內完成",
  async () => {
    const engine = new Analyzer(resolve("engines"), process.cwd());
    try {
      await runAnalysisOnce(engine, "warm", start(9), 7.5, 1, 0.5);
      let mid = start(19);
      for (const p of [60, 72, 288, 300, 97, 290]) mid = play(mid, p);
      const est = await runAnalysisOnce(engine, "perf19", mid, 7.5, 50, 0.55);
      expect(est.ownership).toHaveLength(361);
      expect(est.visits).toBeGreaterThanOrEqual(10);
      expect(est.ms).toBeLessThan(1000);

      const end = deadCornerEndgame();
      const cnt = await runAnalysisOnce(engine, "perf9", end, 6.5, 100, 0.7);
      expect(cnt.ownership).toHaveLength(81);
      expect(cnt.ms).toBeLessThan(1000);
      expect(suggestDead(end, cnt.ownership, 0.6).sort((a, b) => a - b)).toEqual(
        [1, 9, 10],
      );
    } finally {
      engine.close();
    }
  },
  40000,
);
