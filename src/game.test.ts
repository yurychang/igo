import { test, expect } from "vitest";
import { start, play } from "./game";
test("本機雙人對弈輪流落子，角落提子後不可自殺或重疊", () => {
  const game = [1, 0, 9].reduce((g, p) => play(g, p), start(9));
  expect(game.board.slice(0, 2)).toEqual([0, 1]);
  expect(game.captures[1]).toBe(1);
  expect(game.turn).toBe(2);
  expect(() => play(game, 0)).toThrow("自殺");
  expect(() => play(game, 1)).toThrow("已有棋子");
});
test("劫爭禁止立即回提", () => {
  for (const rule of ["中國", "日本"] as const) {
    const ko = [2, 1, 10, 9, 0].reduce((g, p) => play(g, p), start(9, rule));
    expect(() => play(ko, 1)).toThrow(/劫|同形/);
  }
});

test("連續虛手暫停對局，恢復後可區分單劫與全局同形，悔棋回到原盤面", () => {
  for (const rule of ["中國", "日本"] as const) {
    const ko = [2, 1, 10, 9, 0].reduce((g, p) => play(g, p), start(9, rule));
    const end = play(play(ko, "pass"), "pass");
    expect(end.status).toBe("待計分");
    expect(() => play(end, 1)).toThrow();
    expect(end.previous?.previous?.board).toEqual(ko.board);
    const resume = play(end, "resume");
    if (rule === "日本") expect(play(resume, 1).board[0]).toBe(0);
    else expect(() => play(resume, 1)).toThrow("全局同形");
    expect(play(resume, "resign").status).toBe("黑勝（白認輸）");
  }
});
test("讓子擺在星位，白先，九路四子不重複", () => {
  const g = start(9, "日本", 4);
  expect(g.turn).toBe(2);
  expect(g.board.flatMap((v, i) => (v ? [i] : []))).toEqual([20, 24, 56, 60]);
  expect(start(19, "中國", 9).board.filter(Boolean)).toHaveLength(9);
});
test("日本規則重現舊盤面後可選無勝負，普通局面不得宣告", () => {
  const first = start(9, "日本");
  expect(() => play(first, "void")).toThrow();
  const ko = [2, 1, 10, 9, 0].reduce((g, p) => play(g, p), first);
  const repeat = play(play(play(play(ko, "pass"), "pass"), "resume"), 1);
  expect(play(repeat, "void").status).toBe("無勝負");
});
