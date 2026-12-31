import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { FoxGame } from "../foxwq";
import { inRange, mainLineOnly, recordId, type Range } from "./foxwqImport";
import { studyEntry, today } from "./records";
import { Study } from "./study";
import type { Research } from "./useResearch";
import { Winner } from "./Winner";

declare global {
  interface Window {
    foxwq: {
      list(name: string): Promise<FoxGame[]>;
      get(id: string): Promise<string>;
    };
  }
}
const reason = (e: unknown) => (e as Error).message.replace(/^.*?Error: /, "");

function stored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key)!) ?? fallback;
  } catch {
    return fallback;
  }
}
async function download(id: string) {
  const study = new Study(mainLineOnly(await window.foxwq.get(id)));
  study.jump(Infinity);
  return study;
}

export function Foxwq({ r, close }: { r: Research; close: () => void }) {
  const [saved, setSaved] = useState(() => stored<string[]>("foxwqSaved", []));
  const [recent, setRecent] = useState(() =>
    stored<string[]>("foxwqNames", []).slice(0, 5),
  );
  const [name, setName] = useState(() => {
    const last = localStorage.foxwqLast;
    return [...saved, ...recent].includes(last)
      ? last
      : (recent[0] ?? saved[0] ?? "");
  });
  const [range, setRange] = useState(() =>
    stored<Range>("foxwqRange", { days: "", from: "", to: "" }),
  );
  const [rows, list] = useState<FoxGame[]>();
  const [msg, report] = useState("");
  const [status, progress] = useState("");
  // 關閉視窗後停止匯入，晚到的回應也不套用
  const active = useRef(true);
  const busy = !!status;
  const shown = rows?.filter((row) => inRange(row.time, range, today()));

  function storeSaved(next: string[]) {
    localStorage.foxwqSaved = JSON.stringify(next);
    setSaved(next);
  }
  function storeRecent(next: string[]) {
    localStorage.foxwqNames = JSON.stringify(next);
    setRecent(next);
  }
  // 已儲存的帳號不再佔最近查詢的名額
  function save(value: string) {
    localStorage.foxwqLast = value;
    storeSaved([...saved, value]);
    storeRecent(recent.filter((n) => n !== value));
  }
  function filter(next: Partial<Range>) {
    const value = { ...range, ...next };
    localStorage.foxwqRange = JSON.stringify(value);
    setRange(value);
    report("");
  }
  async function run(label: string, task: () => Promise<void>) {
    progress(label);
    report("");
    try {
      await task();
    } catch (e) {
      if (active.current) report(reason(e));
    } finally {
      if (active.current) progress("");
    }
  }
  const search = (target: string) =>
    run("查詢中…", async () => {
      const value = target.trim();
      setName(value);
      list(undefined);
      const games = await window.foxwq.list(value);
      if (!active.current) return;
      // 下次打開自動查詢這個帳號
      localStorage.foxwqLast = value;
      if (!saved.includes(value))
        storeRecent([value, ...recent.filter((n) => n !== value)].slice(0, 5));
      list(games);
    });
  const open = (row: FoxGame) =>
    run("匯入中…", async () => {
      const id = recordId(row.id);
      const saved = await window.archive.get(id);
      const study = saved ? new Study(saved.sgf) : await download(row.id);
      if (!active.current) return;
      study.jump(Infinity);
      if (!r.loadStudy(study, id)) return;
      if (!saved) await window.archive.save(studyEntry(study, id));
      close();
    });
  const importAll = () =>
    run("匯入中…", async () => {
      let added = 0,
        skipped = 0,
        failed = 0,
        streak = 0,
        error = "";
      // 由舊到新寫入，棋譜庫才會把最新的對局排在前面
      const queue = [...shown!].reverse();
      for (const [i, row] of queue.entries()) {
        if (!active.current) return;
        progress(`匯入中 ${i + 1} / ${queue.length}`);
        try {
          const id = recordId(row.id);
          if (await window.archive.get(id)) skipped++;
          else {
            const study = await download(row.id);
            if (!active.current) return;
            await window.archive.save(studyEntry(study, id));
            added++;
          }
          streak = 0;
        } catch (e) {
          failed++;
          error = reason(e);
          // 連續失敗多半是斷線，不必逐盤等到逾時
          if (++streak === 3) break;
        }
      }
      if (active.current)
        report(
          `新增 ${added} 盤，略過已匯入 ${skipped} 盤` +
            (failed ? `，失敗 ${failed} 盤 (${error})` : "") +
            (streak === 3 ? "，已停止" : ""),
        );
    });
  useEffect(() => {
    active.current = true;
    // 上次查詢的帳號直接列出最近棋譜
    if (name) void search(name);
    return () => {
      active.current = false;
    };
  }, []);
  return (
    <section className="library">
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          void search(name);
        }}
      >
        <div className="nickname">
          <input
            aria-label="野狐暱稱"
            placeholder="野狐暱稱"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="button"
            disabled={busy || !name.trim() || saved.includes(name.trim())}
            onClick={() => save(name.trim())}
          >
            儲存
          </button>
        </div>
        <button className="primary" disabled={busy || !name.trim()}>
          查詢
        </button>
      </form>
      {(
        [
          ["已儲存", saved, storeSaved],
          ["最近查詢", recent, storeRecent],
        ] as const
      ).map(
        ([label, names, store]) =>
          !!names.length && (
            <div
              className="accounts"
              role="group"
              aria-label={label}
              key={label}
            >
              <small>{label}</small>
              {names.map((n) => (
                <span key={n}>
                  <button disabled={busy} onClick={() => search(n)}>
                    {n}
                  </button>
                  <button
                    title={"移除 " + n}
                    aria-label={"移除 " + n}
                    disabled={busy}
                    onClick={() => store(names.filter((other) => other !== n))}
                  >
                    <X />
                  </button>
                </span>
              ))}
            </div>
          ),
      )}
      <div className="filters">
        <select
          aria-label="日期範圍"
          value={range.days}
          disabled={busy}
          onChange={(e) => filter({ days: e.target.value })}
        >
          <option value="">全部日期</option>
          <option value="7">最近 7 天</option>
          <option value="30">最近 30 天</option>
          <option value="90">最近 90 天</option>
          <option value="custom">自訂日期</option>
        </select>
        {range.days === "custom" &&
          (["from", "to"] as const).map((key) => (
            <input
              key={key}
              type="date"
              aria-label={key === "from" ? "起始日期" : "結束日期"}
              value={range[key]}
              disabled={busy}
              onChange={(e) => filter({ [key]: e.target.value })}
            />
          ))}
        {shown && (
          <button
            className="primary"
            disabled={busy || !shown.length}
            onClick={importAll}
          >
            匯入符合的 {shown.length} 盤
          </button>
        )}
      </div>
      {status && <p role="status">{status}</p>}
      {msg && <p>{msg}</p>}
      {rows && !shown!.length && (
        <p>{rows.length ? "沒有符合日期的棋譜。" : "沒有公開的棋譜。"}</p>
      )}
      {shown?.map((row) => (
        <div className="entry" key={row.id}>
          <div>
            <strong>
              <span>{row.black}</span>
              <Winner won={row.winner === "B"} />
              <small>vs</small>
              <span>{row.white}</span>
              <Winner won={row.winner === "W"} />
            </strong>
            <p>
              {row.time} · {row.moves} 手{row.title && " · " + row.title}
            </p>
          </div>
          <button disabled={busy} onClick={() => open(row)}>
            匯入
          </button>
        </div>
      ))}
    </section>
  );
}
