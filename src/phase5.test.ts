import { test, expect } from "vitest";
import { start, play } from "./game";
import { debit, begin, finish } from "./clock";
test("基本時間進入多次讀秒，落子重置本次秒數，最後一秒耗盡判負", () => {
  const c = { mode: "byo" as const, main: 60, seconds: 10, periods: 3 };
  const left = debit(begin(c), 73000);
  expect(left).toMatchObject({ main: 0, periods: 2, remaining: 7000 });
  expect(finish(left, c).remaining).toBe(10000);
  expect(debit(left, 16999).lost).toBe(false);
  expect(debit(left, 17000).lost).toBe(true);
});
import { timed, initialGame, timeout } from "./clock";
test("Fischer 有效落子與虛手才加秒，悔棋還原時間，超時不能再落子", () => {
  const timer = { mode: "fischer" as const, main: 60, seconds: 5, periods: 0 };
  const g = initialGame(start(9), timer);
  const next = timed(g, 1, 2000, timer);
  expect(next.clocks?.[1].main).toBe(63000);
  expect(next.previous?.clocks?.[1].main).toBe(60000);
  expect(timed(next, "pass", 1000, timer).clocks?.[2].main).toBe(64000);
  expect(timeout(next, 60000)?.result).toBe("B+T");
  expect(timed(next, 2, 60000, timer).moves).toBe(1);
});
import { score, chain, suggestDead } from "./scoring";
test("中國數子、日本數目，連片死子計俘虜，雙活可排除眼位", () => {
  const g = start(9);
  for (let y = 0; y < 9; y++) {
    g.board[y * 9 + 3] = 1;
    g.board[y * 9 + 5] = 2;
  }
  g.board[0] = g.board[1] = 2;
  const dead = chain(g, 0);
  expect(dead).toEqual([0, 1]);
  expect(score(g, 7.5, dead, [])).toMatchObject({
    black: 36,
    white: 43.5,
    result: "W+7.5",
  });
  g.rule = "日本";
  expect(score(g, 6.5, dead, [])).toMatchObject({
    black: 29,
    white: 33.5,
    result: "W+4.5",
  });
  expect(score(g, 0, dead, [8])).toMatchObject({ black: 29, white: 0 });
  expect(suggestDead(g, [0.95, 0.98])).toEqual([0, 1]);
  // 邊界或稍低確信度死子（> 0.6）應能判死，雙活或未定（<= 0.5）不應誤判
  expect(suggestDead(g, [0.68, 0.72])).toEqual([0, 1]);
  expect(suggestDead(g, [0.35, 0.45])).toEqual([]);
});
import { judge, grade, summary } from "./review";
test("復盤從實際行棋方判斷損失與勝率，最佳手優先，分界包含等號", () => {
  const a = { black: 0.35, lead: -3, best: 2, bestLead: -4 };
  const b = { black: 0.6, lead: 2, best: 5, bestLead: 3 };
  const miss = judge(2, 3, a, b);
  expect(miss.loss).toBe(6);
  expect(miss.scoreDelta).toBe(-5);
  expect(miss.delta).toBeCloseTo(-25);
  expect(grade(miss, [1, 3, 6])).toBe(4);
  const hit = judge(1, 5, b, a);
  expect(hit.scoreDelta).toBe(-5);
  expect(grade(hit, [1, 3, 6])).toBe(0);
  expect(summary([hit, miss])).toEqual({
    black: { loss: 0, match: 100 },
    white: { loss: 6, match: 0 },
  });
});
import { Archive } from "../archive";
test("復盤結果依路線保存並可覆寫", () => {
  const db = new Archive(":memory:");
  expect(db.review("a")).toBeUndefined();
  db.saveReview("a", "1");
  db.saveReview("a", "2");
  expect(db.review("a")).toBe("2");
  db.close();
});
test("SQLite 同局更新，依日期棋手與勝負查詢，復盤依局面及搜尋深度快取", () => {
  const db = new Archive(":memory:");
  const row = {
    id: "a",
    date: "2026-02-01",
    black: "王",
    white: "何",
    moves: 1,
    result: "",
    sgf: "(;SZ[9])",
    snapshot: "{}",
  };
  db.save(row);
  db.save({ ...row, moves: 2, result: "B+T" });
  expect(db.list("王", "2026-02-01", "B")).toHaveLength(1);
  expect(db.list("何", "", "W")).toEqual([]);
  expect(db.get("a")?.moves).toBe(2);
  db.putEval("one", 20, "hello");
  expect(db.lookup("one", 20)).toBe("hello");
  expect(db.lookup("one", 100)).toBeUndefined();
  db.putEval("one", 80, "deep");
  expect(db.lookup("one", 30)).toBe("deep");
  expect(db.lookup("one", 100)).toBeUndefined();
  db.close();
});
import { pack, unpack } from "./records";
test("續弈保留雙方時鐘、歷史和棋手，超時寫入 SGF", () => {
  const timer = { mode: "fischer" as const, main: 30, periods: 0, seconds: 2 };
  const g = timed(initialGame(start(9), timer), 4, 1200, timer);
  const row = pack("x", "2026-01-01", g, {
    size: 9,
    rule: "中國",
    handicap: 0,
    komi: 7.5,
    timer,
    black: "王",
  });
  expect(unpack(row).game).toEqual(g);
  expect(row.sgf).toContain("PB[王]");
  expect(
    pack("x", row.date, timeout(g, 30000)!, unpack(row).config).sgf,
  ).toContain("RE[B+T]");
});
import { candidateGrade } from "./review";
test("候選手顏色以首選為基準，沿用復盤分界", () => {
  const leads = [2, 2.1, 1, -1, -4];
  expect(leads.map((_, i) => candidateGrade(leads, i, [1, 3, 6]))).toEqual([
    0, 1, 2, 3, 4,
  ]);
  expect(candidateGrade(leads, 2, [2, 4, 8])).toBe(1);
});
import { estimate } from "./scoring";
test("形勢判斷依歸屬預測點目，死子依規則計入", () => {
  const g = start(9);
  g.board[0] = 1;
  g.board[1] = 2;
  const own = Array(81).fill(0);
  own[0] = own[1] = 1; // 白子落在黑方地盤
  own[2] = 0.6;
  own[80] = -0.6;
  const japan = estimate({ ...g, rule: "日本" }, 6.5, own, 0.5);
  expect(japan.dead).toEqual([1]);
  expect([japan.black, japan.white]).toEqual([3, 7.5]);
  const china = estimate(g, 7.5, own, 0.5);
  expect([china.black, china.white]).toEqual([3, 8.5]);
  expect(estimate(g, 7.5, own, 0.7).territory).toEqual([0, 1, 0]);
  expect(estimate(g, 7.5, own, 0.5, [1]).dead).toEqual([]);
});

test("棋譜庫依來源篩選，可複選", () => {
  const db = new Archive(":memory:");
  const row = {
    date: "2026-02-01",
    black: "甲",
    white: "乙",
    moves: 1,
    result: "",
    sgf: "(;SZ[9])",
    snapshot: "",
  };
  db.save({ ...row, id: "a", snapshot: "{}" });
  db.save({ ...row, id: "foxwq-1" });
  db.save({ ...row, id: "b" });
  const ids = (...sources: ("match" | "foxwq" | "sgf")[]) =>
    db
      .list("", "", "", sources)
      .map((r) => r.id)
      .sort();
  expect(ids()).toEqual(["a", "b", "foxwq-1"]);
  expect(ids("foxwq")).toEqual(["foxwq-1"]);
  expect(ids("match", "sgf")).toEqual(["a", "b"]);
  db.close();
});
