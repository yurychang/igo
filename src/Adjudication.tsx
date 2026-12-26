import { useState, useEffect, useMemo } from "react";
import { score, chain, suggestDead } from "./scoring";
import { queryFor } from "./analysis";
import { useMatch } from "./store";
export function useScore() {
  const { game: g, config, backend, confirm, move, undo } = useMatch();
  const [dead, set] = useState<number[]>([]);
  const [neutral, exclude] = useState<number[]>([]);
  const [msg, report] = useState("");
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const id = useMemo(() => crypto.randomUUID(), [g]);
  useEffect(
    () =>
      window.archive.subscribe((e) => {
        if (e.id === id) report(`KataGo 判斷中… · ${e.status}`);
      }),
    [id],
  );
  useEffect(() => {
    set((old) => (old.length ? [] : old));
    exclude((old) => (old.length ? [] : old));
    report("");
    wait(false);
    fail(false);
    // 未標死子前，混有死子的空地不屬任何一方，所以進入計分即自動判斷
    if (g.status === "待計分") void suggest();
    return () => window.archive.cancel(id);
  }, [g, id]);
  const result = useMemo(
    () =>
      g.status === "待計分" ? score(g, config.komi, dead, neutral) : undefined,
    [g, config.komi, dead, neutral],
  );
  if (!result)
    return {
      busy,
      marks: undefined,
      dead,
      toggle: () => {},
      panel: null,
      result,
    };
  const marks: Record<number, string> = {};

  for (const p of neutral) if (!g.board[p]) marks[p] = "·";
  function toggle(p: number) {
    if (busy) return;
    const group = chain(g, p),
      list = g.board[p] ? dead : neutral;
    const next = list.includes(p)
      ? list.filter((i) => !group.includes(i))
      : [...list, ...group];
    if (g.board[p]) set(next);
    else exclude(next);
    report("已依手動標記重新計算");
  }
  async function suggest() {
    wait(true);
    fail(false);
    report("KataGo 判斷中…");
    try {
      const before = g.previous?.previous ?? g;
      const { packet, status, cached } = await window.archive.evaluate(
        id,
        queryFor(before, config.komi),
        100,
        backend,
        { maxTime: 0.7, minCacheVisits: 30 },
      );
      if (useMatch.getState().game !== g) return;
      if (!packet.ownership) throw Error("引擎缺少地盤資料");
      const stones = suggestDead(g, packet.ownership, 0.6);
      set(stones);
      report(
        "AI 建議移除 " +
          stones.length +
          " 子，請雙方確認。 · " +
          (cached ? "快取" : status),
      );
    } catch (e) {
      if (useMatch.getState().game !== g) return;
      report("自動判斷死子失敗: " + (e as Error).message);
      fail(true);
    } finally {
      window.archive.cancel(id);
      if (useMatch.getState().game === g) wait(false);
    }
  }
  const panel = (
    <aside className="adjudication">
      <h2>終局計分</h2>
      <p>
        {g.rule}規則 · 白貼 {config.komi} 目
      </p>
      <h2 className="verdict">{busy ? "判斷死子中…" : result.status}</h2>
      <table>
        <thead>
          <tr>
            <th></th>
            <th>地</th>
            <th>{g.rule === "中國" ? "活子" : "俘虜"}</th>
            <th>貼目</th>
            <th>總計</th>
          </tr>
        </thead>
        <tbody>
          {[1, 2].map((i) => (
            <tr key={i}>
              <th>{i === 1 ? "黑" : "白"}</th>
              <td>{result.territory[i]}</td>
              <td>{result.extra[i]}</td>
              <td>{i === 1 ? 0 : config.komi}</td>
              <td>{i === 1 ? result.black : result.white}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        點棋子切換整串死活，半透明棋子為死子。點空點可排除或恢復整片地，例如日本規則的雙活眼位。
      </p>
      {msg && <p>{msg}</p>}
      {failed && <button onClick={suggest}>重試</button>}
      <div className="grow" />
      <button
        className="primary"
        disabled={busy}
        onClick={() => confirm(result.status, result.result)}
      >
        確認結果
      </button>
      <div className="actions">
        <button onClick={undo}>悔棋</button>
        <button onClick={() => move("resume")}>恢復對弈</button>
      </div>
    </aside>
  );
  return { busy, marks, dead, toggle, panel, result };
}
