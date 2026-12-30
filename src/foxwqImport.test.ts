import { expect, test } from "vitest";
import { inRange, mainLineOnly } from "./foxwqImport";
import { Study } from "./study";

test("匯入只留實戰主線，捨棄解說分支與註解", () => {
  const sgf = mainLineOnly(
    "(;SZ[19]KM[375]C[開場]AP[foxwq];B[pd](;W[dd]C[好棋];B[dp])(;W[ot];B[pp]))",
  );
  expect(sgf).not.toContain("C[");
  const s = new Study(sgf);
  s.jump(Infinity);
  expect(s.current.game.moves).toBe(3);
  expect(s.root.children[0].children).toHaveLength(1);
});

test("日期範圍含今天與起訖當日", () => {
  const range = (days: string, from = "", to = "") => ({ days, from, to });
  const match = (time: string, value: ReturnType<typeof range>) =>
    inRange(time + " 12:00:00", value, "2026-03-03");
  expect(match("2020-01-01", range(""))).toBe(true);
  expect(match("2026-02-25", range("7"))).toBe(true);
  expect(match("2026-02-24", range("7"))).toBe(false);
  const custom = range("custom", "2026-01-01", "2026-01-31");
  expect(match("2026-01-01", custom)).toBe(true);
  expect(match("2026-01-31", custom)).toBe(true);
  expect(match("2026-02-01", custom)).toBe(false);
  expect(match("2025-12-31", range("custom", "", "2026-01-31"))).toBe(true);
});
