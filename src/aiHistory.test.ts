import { expect, test } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Archive } from "../archive";
import { defaultAI } from "./ai";
import { aiHistory, readHistory } from "./aiHistory";
import { play, start } from "./game";
import { pack, studyEntry, unpack } from "./records";
import { Study } from "./study";

const config = {
  size: 9,
  rule: "中國",
  handicap: 0,
  komi: 7.5,
  ai: defaultAI,
} as const;
const runtime = {
  backend: "CPU",
  version: "1.19",
  model: "test].bin.gz",
} as const;

test("棋力變化保留生效手數，續弈與 SGF 研究副本保留實際引擎，悔棋不保留撤回的應手", () => {
  const one = { ...play(start(9), 1), aiTurn: { settings: defaultAI } };
  const two = { ...play(one, 2), aiTurn: { settings: defaultAI, runtime } };
  const ai = { ...defaultAI, rank: "1d" };
  const three = { ...play(two, 3), aiTurn: { settings: ai } };
  const four = { ...play(three, 4), aiTurn: { settings: ai, runtime } };
  const row = pack("id", "2026-12-27", four, { ...config, ai });
  const expected = [
    { from: 1, settings: defaultAI, runtime },
    { from: 3, settings: ai, runtime },
  ];
  expect(readHistory(row.ai)).toEqual(expected);
  expect(aiHistory(unpack(row).game, ai)).toEqual(expected);
  expect(readHistory(studyEntry(new Study(row.sgf), "copy").ai)).toEqual(
    expected,
  );
  expect(row.sgf).not.toContain("WR[");
  expect(aiHistory(two, defaultAI)).toEqual(expected.slice(0, 1));
  expect(aiHistory(two, ai).at(-1)).toEqual({ from: 3, settings: ai });
  expect(aiHistory(start(9))).toEqual([]);
  expect(readHistory('[{"from":1,"settings":{}}]')).toEqual([]);
});

test("舊棋譜庫從實戰快照補上設定，不替缺少設定的研究棋譜推測棋力", () => {
  const dir = mkdtempSync(join(tmpdir(), "igo-ai-"));
  const file = join(dir, "old.sqlite");
  try {
    const old = new DatabaseSync(file);
    old.exec(
      "CREATE TABLE games(id TEXT PRIMARY KEY,date TEXT,black TEXT,white TEXT,moves INTEGER,result TEXT,sgf TEXT,snapshot TEXT,updated INTEGER)",
    );
    const insert = old.prepare(
      "INSERT INTO games VALUES(?, '2026-12-27','黑棋','KataGo',1,'','(;PW[KataGo])',?,?)",
    );
    insert.run("a", JSON.stringify({ config }), 2);
    insert.run("b", "", 1);
    old.close();
    const db = new Archive(file);
    try {
      const [live, study] = db.list();
      expect(readHistory(live.ai)).toEqual([{ from: 1, settings: defaultAI }]);
      expect(readHistory(study.ai)).toEqual([]);
      expect(db.get("a")?.sgf).toBe("(;PW[KataGo])");
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
