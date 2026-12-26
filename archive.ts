import { DatabaseSync } from "node:sqlite";
export type Entry = {
  id: string;
  date: string;
  black: string;
  white: string;
  moves: number;
  result: string;
  sgf: string;
  snapshot: string;
  ai?: string;
};
export type Listing = Omit<Entry, "sgf" | "snapshot"> & { live: number };
export class Archive {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
   PRAGMA busy_timeout=3000;
   PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY,date TEXT,black TEXT,white TEXT,moves INTEGER,result TEXT,sgf TEXT,snapshot TEXT,updated INTEGER);
   CREATE INDEX IF NOT EXISTS played ON games(date,result);
   CREATE TABLE IF NOT EXISTS evaluations(position TEXT,visits INTEGER,data TEXT,PRIMARY KEY(position,visits));
   CREATE TABLE IF NOT EXISTS reviews(line TEXT PRIMARY KEY, data TEXT);
  `);
    // 舊版依欄位位置寫入 games，將摘要獨立儲存，讓舊版仍能讀寫原表。
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS game_ai(id TEXT PRIMARY KEY, updated INTEGER, ai TEXT);
      INSERT OR REPLACE INTO game_ai(id, updated, ai)
      SELECT id, updated, json_array(json_object('from',1,'settings',json_extract(snapshot,'$.config.ai')))
      FROM games LEFT JOIN game_ai USING(id,updated)
      WHERE (white='KataGo' OR black='KataGo') AND ai IS NULL
      AND CASE WHEN json_valid(snapshot) THEN json_type(snapshot,'$.config.ai')='object' ELSE 0 END;
    `);
  }
  save(row: Entry) {
    const updated = Date.now();
    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("INSERT OR REPLACE INTO games VALUES(?,?,?,?,?,?,?,?,?)")
        .run(
          row.id,
          row.date,
          row.black,
          row.white,
          row.moves,
          row.result,
          row.sgf,
          row.snapshot,
          updated,
        );
      if (row.ai)
        this.db
          .prepare("INSERT OR REPLACE INTO game_ai VALUES(?,?,?)")
          .run(row.id, updated, row.ai);
      else this.db.prepare("DELETE FROM game_ai WHERE id=?").run(row.id);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  find(sgf: string) {
    return this.db
      .prepare("SELECT id FROM games WHERE sgf=? AND snapshot=''")
      .get(sgf)?.id as string | undefined;
  }
  list(player = "", date = "", result = "") {
    return this.db
      .prepare(
        `SELECT id,date,black,white,moves,result,ai,length(snapshot)>0 AND result='' AS live FROM games LEFT JOIN game_ai USING(id,updated)
   WHERE (instr(lower(black),lower(?))>0 OR instr(lower(white),lower(?))>0)
   AND (?='' OR date=?) AND (?='' OR CASE WHEN ?='live' THEN result='' AND length(snapshot)>0 ELSE substr(result,1,1)=? END)
   ORDER BY updated DESC`,
      )
      .all(player, player, date, date, result, result, result) as Listing[];
  }
  get(id: string) {
    return this.db
      .prepare(
        "SELECT * FROM games LEFT JOIN game_ai USING(id,updated) WHERE id=?",
      )
      .get(id) as Entry | undefined;
  }
  review(line: string) {
    return this.db.prepare("SELECT data FROM reviews WHERE line=?").get(line)
      ?.data as string | undefined;
  }
  saveReview(line: string, data: string) {
    this.db
      .prepare("INSERT OR REPLACE INTO reviews VALUES(?,?)")
      .run(line, data);
  }
  lookup(key: string, visits: number) {
    return this.db
      .prepare(
        "SELECT data FROM evaluations WHERE position=? AND visits>=? ORDER BY visits DESC LIMIT 1",
      )
      .get(key, visits)?.data as string | undefined;
  }
  putEval(key: string, visits: number, data: string) {
    this.db
      .prepare("INSERT OR REPLACE INTO evaluations VALUES(?,?,?)")
      .run(key, visits, data);
  }
  close() {
    this.db.close();
  }
}
