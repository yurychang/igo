import { test, expect } from "vitest";
import { parse, serialize } from "./sgf";
test("棋譜往返保留中文、多值屬性、跳脫文字、虛手及巢狀分支", () => {
  const tree = parse(
    String.raw`(;FF[4]GM[1]SZ[9]PB[王]XX[A][B];B[aa]C[左\]右\\](;W[])(;W[bb](;B[cc])(;B[dd])))`,
  );
  const node = tree.children[0];
  expect(node.props.C).toEqual(["左]右\\"]);
  expect(node.children[0].props.W).toEqual([""]);
  expect(node.children[1].children[1].props.B).toEqual(["dd"]);
  expect(parse(serialize(tree))).toEqual(tree);
  expect(tree.props.XX).toEqual(["A", "B"]);
});
import { Study } from "./study";
test("載入擺棋、指定行棋方、提子與虛手，拒絕無效棋譜", () => {
  const s = new Study("(;SZ[9]AB[ba:ca]AW[aa]PL[B];B[ab];W[])");
  expect(s.root.game.board[2]).toBe(1);
  s.jump(2);
  expect(s.current.game.captures[1]).toBe(1);
  expect(s.current.game.last).toBe("pass");
  expect(() => new Study("(;SZ[9];B[jj])")).toThrow();
  expect(() => new Study("(;SZ[9]C[斷裂)")).toThrow();
  expect(() => new Study("(;SZ[11])")).toThrow();
});
test("在同一局面試下可復用分支、提升、設為主線及刪除", () => {
  const s = new Study("(;SZ[9];B[aa](;W[bb])(;W[cc]))");
  s.jump(1);
  s.move(30);
  s.back();
  s.move(30);
  s.promote();
  expect(s.current.parent?.children.map((c) => c.props.W[0])).toEqual([
    "bb",
    "dd",
    "cc",
  ]);
  s.mainLine();
  const copy = new Study(s.save());
  copy.jump(2);
  expect(copy.current.game.last).toBe(30);
  copy.remove();
  expect(copy.current.children.length).toBe(2);
  expect(copy.current.game.moves).toBe(1);
});
import { fromMatch, marks } from "./study";
import { start, play } from "./game";
test("實戰副本保留讓子與虛手，擺棋及節點標記不改變實戰", () => {
  const g = play(start(9, "日本", 2), "pass");
  const s = fromMatch(g, 0.5);
  s.setup("AB", 0);
  s.setup("PL", "W");
  s.mark(1, "TR");
  s.mark(2, "LB", "A");
  s.mark(3, "LB", "12");
  s.current.props.C = ["試下"];
  const copy = new Study(s.save());
  copy.jump(Infinity);
  expect(copy.current.game.turn).toBe(2);
  expect(copy.current.game.board[0]).toBe(1);
  expect(copy.current.game.moves).toBe(1);
  expect(marks(copy.current)).toEqual({ 1: "△", 2: "A", 3: "12" });
  expect(g.board[0]).toBe(0);
  expect(copy.root.props.KM).toEqual(["0.5"]);
});
import { readFileSync } from "node:fs";
test("範例棋譜提供兩種白棋應手與對應標記", () => {
  const s = new Study(readFileSync("example.sgf", "utf8"));
  s.jump(3);
  expect(s.current.children.map((p) => p.props.W[0])).toEqual(["dp", "cq"]);
  expect(marks(s.current)).toEqual({ 288: "A", 306: "B" });
});
