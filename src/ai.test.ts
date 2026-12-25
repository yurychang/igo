import { expect, test } from "vitest";
import { start, play } from "./game";
import { requestFor, reply, undoTarget } from "./ai";
test("重建 9 路讓子、虛手與行棋順序，GTP 略過 I 欄並反轉縱座標", () => {
  const g = play(play(start(9, "日本", 2), "pass"), 8);
  expect(requestFor(g, 0.5)).toEqual({
    size: 9,
    rule: "日本",
    komi: 0.5,
    initial: ["G7", "C3"],
    moves: ["W pass", "B J9"],
    turn: "W",
  });
  expect(reply("J9", 9)).toBe(8);
  expect(reply("pass", 19)).toBe("pass");
  expect(reply("RESIGN", 19)).toBe("resign");
  expect(() => reply("I5", 9)).toThrow();
  expect(() => reply("T2", 9)).toThrow();
});
test("AI 先行不可撤銷，思考中或應手後都退到玩家上次落子前", () => {
  const opening = play(start(9), 1);
  expect(undoTarget(opening, 1)).toBeUndefined();
  const human = play(opening, 2);
  expect(undoTarget(human, 1)).toBe(opening);
  expect(undoTarget(play(human, "pass"), 1)).toBe(opening);
  expect(undoTarget(play(human, 3))).toBe(human);
});
import { fromMatch } from "./study";
test("研究與 SGF 記錄 AI 所執顏色，不將模擬棋力當作正式段位", () => {
  const s = fromMatch(play(start(9), 1), 7.5, 1);
  expect(s.root.props.PB).toEqual(["KataGo"]);
  expect(s.root.props.BR).toBeUndefined();
});
