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
import { Study, sequenceNumbers, type Position } from "./study";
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
test("切換分支後退回分岔前再前進會沿該分支走，點回主線則恢復主線", () => {
  const s = new Study("(;SZ[9];B[aa];W[bb];B[cc];W[dd])");
  const main3 = s.root.children[0].children[0].children[0];
  const main4 = main3.children[0];
  s.jump(2);
  // 在第 2 手分岔出建議分支 (B[ee] -> W[ff] -> B[gg])
  s.move(40);
  const b3 = s.current;
  s.move(50);
  const b4 = s.current;
  s.move(60);
  const b5 = s.current;
  // 退回到分岔前（第 0 手），再逐手前進與 jump 應沿新分支走
  s.jump(0);
  s.forward();
  s.forward();
  s.forward();
  expect(s.current).toBe(b3);
  s.forward();
  expect(s.current).toBe(b4);
  s.jump(1);
  s.jump(Infinity);
  expect(s.current).toBe(b5);
  // 點回主線後，再退回分岔前並前進會改回走主線
  s.current = main4;
  s.jump(1);
  s.jump(3);
  expect(s.current).toBe(main3);
  s.forward();
  expect(s.current).toBe(main4);
  // 刪除目前偏好分支後，前進改回 children[0]
  s.current = b3;
  s.remove();
  s.jump(1);
  s.jump(3);
  expect(s.current).toBe(main3);
});
test("建議落點編號依序標註 1..N，退回分岔前隱藏，再次點選建議落點重頭起算", () => {
  const s = new Study("(;SZ[9];B[aa];W[bb])");
  s.jump(2);
  const firstSeq = new Map<Position, number>();
  for (const [i, p] of [20, 21, 30, 31, 40].entries()) {
    s.move(p);
    firstSeq.set(s.current, i + 1);
  }
  expect(sequenceNumbers(s.current, firstSeq)).toEqual({
    20: 1,
    21: 2,
    30: 3,
    31: 4,
    40: 5,
  });
  // 退回兩手只留前 3 手編號
  s.back();
  s.back();
  expect(sequenceNumbers(s.current, firstSeq)).toEqual({
    20: 1,
    21: 2,
    30: 3,
  });
  // 退回到分岔前不顯示編號
  s.jump(2);
  expect(sequenceNumbers(s.current, firstSeq)).toBeUndefined();
  // 前進回分支恢復編號
  s.jump(Infinity);
  expect(sequenceNumbers(s.current, firstSeq)).toEqual({
    20: 1,
    21: 2,
    30: 3,
    31: 4,
    40: 5,
  });
  // 再次點選建議落點：前一次編號移除，新落子重新從 1 起算
  const secondSeq = new Map<Position, number>();
  for (const [i, p] of [50, 51, 60].entries()) {
    s.move(p);
    secondSeq.set(s.current, i + 1);
  }
  expect(sequenceNumbers(s.current, secondSeq)).toEqual({
    50: 1,
    51: 2,
    60: 3,
  });
  // 退回前一次分支末端也不再出現舊編號
  s.jump(7);
  expect(sequenceNumbers(s.current, secondSeq)).toBeUndefined();
});
test("同一分支上下切換保留建議編號，走到其他分支後移除", () => {
  const s = new Study("(;SZ[9];B[aa];W[bb](;B[cc]))");
  s.jump(2);
  const fork = s.current;
  s.suggest([30, 31, 40]);
  const end = s.current;
  const all = { 30: 1, 31: 2, 40: 3 };
  expect(s.numbers()).toEqual(all);
  // 退到分岔前再沿同一分支走回來
  s.jump(0);
  expect(s.numbers()).toBeUndefined();
  s.jump(Infinity);
  expect(s.numbers()).toEqual(all);
  // 在分支末端之後續下仍屬同一分支
  s.move(50);
  expect(s.numbers()).toEqual(all);
  // 回到上游改走其他分支後，再回來也不顯示
  s.current = fork;
  s.current = fork.children[0];
  s.current = end;
  expect(s.numbers()).toBeUndefined();
  // 在建議手順中途改走別手也算離開
  s.current = fork;
  s.suggest([30, 31, 40]);
  s.back();
  s.move(60);
  s.back();
  s.forward();
  s.jump(2);
  s.current = end;
  expect(s.numbers()).toBeUndefined();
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
test("放大百倍的野狐貼目換算為目數", () => {
  const komi = (props: string) => new Study(`(;SZ[19]${props})`).root.props.KM;
  // 中國規則以百分之一子記錄
  expect(komi("RU[Chinese]KM[375]AP[GNU Go:3.8]AP[foxwq]")).toEqual(["7.5"]);
  expect(komi("RU[Japanese]KM[650]AP[foxwq]")).toEqual(["6.5"]);
  expect(komi("RU[Chinese]KM[0]AP[foxwq]")).toEqual(["0"]);
  expect(komi("RU[Chinese]KM[7.5]AP[foxwq]")).toEqual(["7.5"]);
  // 經其他軟體另存後 AP 不再是 foxwq
  expect(komi("RU[Chinese]KM[375]AP[Sabaki:0.52]")).toEqual(["7.5"]);
});
