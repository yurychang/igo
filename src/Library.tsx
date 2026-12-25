import { useEffect, useState } from "react";
import { useMatch } from "./store";
import type { Listing } from "../archive";
import { Study } from "./study";
import type { Research } from "./useResearch";
import { studyEntry } from "./records";
import { Winner } from "./Winner";

export function Library({ r, close }: { r: Research; close: () => void }) {
  const [rows, list] = useState<Listing[]>([]);
  const [name, search] = useState(""),
    [date, setDate] = useState(""),
    [result, filter] = useState("");
  const [msg, report] = useState("");
  const [version, update] = useState(0);
  useEffect(() => {
    let active = true;
    window.archive
      .list(name, date, result)
      .then((data) => {
        if (active) list(data);
      })
      .catch((e) => report(e.message));
    return () => {
      active = false;
    };
  }, [name, date, result, version]);
  async function load(id: string, live = false) {
    try {
      const row = await window.archive.get(id);
      if (live) {
        r.leave();
        useMatch.getState().load(row);
      } else {
        const study = new Study(row.sgf);
        study.jump(Infinity);
        // 實戰紀錄另存研究副本，避免試下覆蓋實戰
        if (!r.loadStudy(study, row.snapshot ? undefined : row.id)) return;
      }
      close();
    } catch (e) {
      report((e as Error).message);
    }
  }
  return (
    <section className="library">
      <div className="filters">
        <input
          aria-label="搜尋棋手"
          placeholder="搜尋棋手"
          value={name}
          onChange={(e) => search(e.target.value)}
        />
        <input
          aria-label="對局日期"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <select
          aria-label="勝負"
          value={result}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">全部結果</option>
          <option value="B">黑勝</option>
          <option value="W">白勝</option>
          <option value="0">和棋</option>
          <option value="V">無勝負</option>
          <option value="live">可續弈</option>
        </select>
      </div>
      {r.study && (
        <button
          onClick={async () => {
            try {
              await window.archive.save(
                studyEntry(r.study!, crypto.randomUUID()),
              );
              update(version + 1);
              report("已加入研究副本");
            } catch (e) {
              report((e as Error).message);
            }
          }}
        >
          加入目前研究副本
        </button>
      )}
      {msg && <p>{msg}</p>}
      {!rows.length && <p>沒有符合的棋譜。對弈落子或開啟 SGF 後會自動加入。</p>}
      {rows.map((row) => (
        <div className="entry" key={row.id}>
          <div>
            <strong>
              <span>{row.black}</span>
              <Winner won={row.result.startsWith("B")} />
              <small>vs</small>
              <span>{row.white}</span>
              <Winner won={row.result.startsWith("W")} />
            </strong>
            <p>
              {row.date} · {row.moves} 手 ·{" "}
              {row.result || (row.live ? "未完成" : "研究")}
            </p>
          </div>
          {row.live === 1 && (
            <button className="primary" onClick={() => load(row.id, true)}>
              續弈
            </button>
          )}
          <button onClick={() => load(row.id)}>開啟研究</button>
        </div>
      ))}
    </section>
  );
}
