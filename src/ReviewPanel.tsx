import { useEffect, useRef, useState } from "react";
import { useMatch } from "./store";
import { finished, type Research } from "./useResearch";
import { fromMatch, type Position, type Study } from "./study";
import { metadata } from "./records";
import { queryFor, readAnalysis } from "./analysis";
import {
  reviewLimits,
  grade,
  summary,
  judge,
  type Eval,
  type Judgement,
} from "./review";
import type { Game } from "./game";

function line(p: Position, study: Study) {
  const nodes: Position[] = [];
  let end = p;
  while (end.children.length) end = study.next(end)!;
  for (let n: Position | undefined = end; n; n = n.parent) nodes.push(n);
  return nodes
    .reverse()
    .filter(
      (n) =>
        n.game.moves > (n.parent?.game.moves ?? 0) && n.game.last !== undefined,
    );
}
const names = ["最佳手", "好手", "疑問手", "失誤", "大失誤"];
type StoredRow = Omit<Judgement, "scoreDelta"> & { scoreDelta?: number };
type Row = StoredRow & { node: Position };
// 復盤的對象：棋譜樹，以及它所屬的實戰局面
type Subject = { study: Study; live?: Game };
type Point = { move: number; black: number };
type Saved = { visits: number; rows: StoredRow[]; points: Point[] };
// 以分支末端的完整棋步、規則與貼目識別一條路線
function keyOf(end: Game, komi: number) {
  return JSON.stringify(queryFor(end, komi));
}
function signedNumber(v: number, digits = 1) {
  const clean = Math.abs(v) < 0.05 ? 0 : v;
  return (clean > 0 ? "+" : "") + clean.toFixed(digits);
}
export function ordered(limits: number[]) {
  return limits[0] > 0 && limits[0] < limits[1] && limits[1] < limits[2];
}
export function useReview(r: Research, live: Game) {
  const { config, date, backend } = useMatch();
  const [subject, setSubject] = useState<Subject>();
  const [visits, setVisits] = useState(30);
  const [limits, adjust] = useState(reviewLimits);
  const [results, set] = useState<Row[]>([]);
  const [points, plot] = useState<Point[]>([]);
  const [total, size] = useState(0);
  const [busy, wait] = useState(false);
  const [error, setError] = useState("");
  const job = useRef("");
  const valid = !!subject && belongs(subject);
  function belongs({ study, live: source }: Subject) {
    if (!r.study) return source === live;
    return r.study === study || (!!r.source && r.source === source);
  }
  function stop() {
    if (job.current) window.archive.cancel(job.current);
    job.current = "";
  }
  useEffect(() => stop, []);
  function cancel() {
    stop();
    wait(false);
  }
  useEffect(() => {
    if (busy && !valid) cancel();
  }, [busy, valid]);
  // 目前路線復盤過就直接載入，不必重算
  useEffect(() => {
    if (busy || valid) return;
    const study =
      r.study ??
      fromMatch(
        live,
        config.komi,
        config.ai?.color,
        metadata(config, date, live),
      );
    const steps = line(study.current, study);
    if (!steps.length) return;
    const komi = Number(study.root.props.KM?.[0] ?? 0);
    let current = true;
    window.archive
      .review(keyOf(steps.at(-1)!.game, komi))
      .then((data) => {
        if (!current || !data) return;
        const saved = JSON.parse(data) as Saved;
        reset();
        setSubject({ study, live: r.study ? r.source : live });
        setVisits(saved.visits);
        size(steps.length);
        set(saved.rows.map((row, i) => ({ ...row, node: steps[i] })));
        plot(saved.points);
      })
      .catch((e) => setError(e.message));
    return () => {
      current = false;
    };
  }, [busy, valid, live, r.study, r.study?.current]);
  function reset() {
    set([]);
    plot([]);
    setError("");
  }
  async function run() {
    stop();
    const study =
      r.study ??
      fromMatch(
        live,
        config.komi,
        config.ai?.color,
        metadata(config, date, live),
      );
    const steps = line(study.current, study);
    if (!steps.length) return setError("尚無可復盤的棋步");
    const komi = Number(study.root.props.KM?.[0] ?? 0);
    const id = (job.current = crypto.randomUUID());
    reset();
    setSubject({ study, live: r.study ? r.source : live });
    size(steps.length);
    const plan = steps.map((node) => {
      const g = node.game,
        prior = node.parent?.game ?? g.previous!;
      const color = node.props.B ? (1 as const) : (2 as const);
      return {
        node,
        g,
        color,
        before: prior.turn === color ? prior : { ...prior, turn: color },
      };
    });
    const key = keyOf(steps.at(-1)!.game, komi);
    const evaluations = new Map<Game, Eval>();
    const output: Row[] = [],
      curve: Point[] = [];
    // 中途停止時，不以較短的結果蓋掉先前較完整的紀錄
    const stored = await window.archive.review(key);
    const kept = stored ? (JSON.parse(stored) as Saved).rows.length : 0;
    if (id !== job.current) return;
    wait(true);
    async function evaluate(g: Game) {
      const known = evaluations.get(g);
      if (known) return known;
      if (id !== job.current) throw Error("已停止");
      const { packet } = await window.archive.evaluate(
        id,
        queryFor(g, komi),
        visits,
        backend,
      );
      if (id !== job.current) throw Error("已停止");
      const f = readAnalysis(packet, g);
      const best = f.candidates[0];
      const data = {
        black: f.black,
        lead: f.lead,
        best: best?.point,
        bestLead: best ? best.lead * (g.turn === 1 ? 1 : -1) : f.lead,
      };
      evaluations.set(g, data);
      return data;
    }
    try {
      for (const { node, g, color, before: prior } of plan) {
        const before = await evaluate(prior);
        const after = await evaluate(g);
        output.push({ ...judge(color, g.last!, before, after), node });
        if (!curve.length)
          curve.push({ move: g.moves - 1, black: before.black });
        curve.push({ move: g.moves, black: after.black });
        set([...output]);
        plot([...curve]);
        if (output.length >= kept)
          await window.archive.saveReview(
            key,
            JSON.stringify({
              visits,
              rows: output.map(({ node, ...row }) => row),
              points: curve,
            } satisfies Saved),
          );
      }
    } catch (e) {
      const msg = (e as Error).message;
      if (job.current === id && msg !== "已停止") setError(msg);
    } finally {
      if (job.current === id) {
        wait(false);
        stop();
      }
    }
  }
  // 對局結束前不從實戰跳進研究模式
  const locked = !r.study && !finished(live);
  // 跳到復盤過的局面；目前棋譜不是復盤時那一棵時，沿相同棋步走過去
  function go(node: Position) {
    if (!subject || locked) return;
    const target = r.study ?? subject.study;
    if (!r.study && !r.loadStudy(target)) return;
    r.edit(() => {
      let p = node;
      while (p.parent?.children.includes(p)) p = p.parent;
      if (p === target.root) {
        target.current = node;
        return;
      }
      const path: (number | "pass")[] = [];
      for (let n = node; n.parent; n = n.parent)
        if (n.props.B || n.props.W) path.unshift(n.game.last!);
      target.current = target.root;
      for (const step of path) target.move(step);
    });
  }
  const rows = valid ? results : [];
  return {
    rows,
    curve: valid ? points : [],
    locked,
    total: valid ? total : 0,
    busy,
    error: valid || busy ? error : "",
    visits,
    limits,
    run,
    cancel,
    precision(v: number) {
      setVisits(v);
    },
    threshold(i: number, value: number) {
      const next = limits.slice();
      next[i] = value;
      adjust(next);
      if (ordered(next)) localStorage.thresholds = JSON.stringify(next);
    },
    before: (row: Row) => go(row.node.parent ?? row.node),
    seek(move: number) {
      const row = rows.find((v) => v.node.game.moves === move);
      if (row) go(row.node);
      else if (rows[0]) go(rows[0].node.parent ?? rows[0].node);
    },
    mistakes: rows
      .filter((row) => grade(row, limits) >= 3)
      .map((row) => ({
        move: row.node.game.moves,
        color: row.color,
        grade: grade(row, limits),
        scoreDelta: row.scoreDelta ?? -row.loss,
        delta: row.delta,
      })),
  };
}
export type Review = ReturnType<typeof useReview>;

export function ReviewSettings({ review: v }: { review: Review }) {
  const valid = ordered(v.limits);
  return (
    <>
      <div className="setting-group">
        <h4>全局復盤設定</h4>
        <label>
          復盤精度
          <select
            disabled={v.busy}
            aria-label="復盤精度"
            value={v.visits}
            onChange={(e) => v.precision(+e.target.value)}
          >
            {[10, 30, 100, 500, 3000].map((n) => (
              <option key={n} value={n}>
                每局面 {n} 次
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="setting-group">
        <h4>失誤門檻（目）</h4>
        {v.limits.map((value, i) => (
          <label key={i}>
            {names[i + 2]}
            <input
              type="number"
              min=".1"
              step=".1"
              value={value || ""}
              onChange={(e) => v.threshold(i, +e.target.value)}
            />
          </label>
        ))}
        {!valid && <p className="setting-error">請輸入三個由小至大的正數。</p>}
      </div>
    </>
  );
}

export function ReviewSection({ review: v }: { review: Review }) {
  const [major, filter] = useState(true);
  const [side, setSide] = useState<0 | 1 | 2>(0);
  const { rows, limits, busy } = v;
  const stats = summary(rows as Judgement[]);
  const valid = ordered(limits);
  const sideRows = side ? rows.filter((row) => row.color === side) : rows;
  const mistakeCount = sideRows.filter((row) => grade(row, limits) >= 3).length;
  const shown = sideRows.filter((row) => !major || grade(row, limits) >= 3);
  return (
    <section className="review">
      <div className="filters review-header">
        <strong>全局復盤</strong>
        {busy ? (
          <button onClick={v.cancel}>停止復盤</button>
        ) : (
          <button className="primary" onClick={v.run} disabled={!valid}>
            開始復盤
          </button>
        )}
      </div>
      {busy && (
        <div className="filters">
          <progress max={v.total || 1} value={rows.length} />
          <span>
            {rows.length} / {v.total} 手
          </span>
        </div>
      )}
      {v.error && <p className="review-error">{v.error}</p>}
      {rows.length > 0 && (
        <>
          <table className="totals">
            <thead>
              <tr>
                <td />
                <th scope="col">
                  <i className="stone c1" /> 黑
                </th>
                <th scope="col">
                  <i className="stone c2" /> 白
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">最佳手吻合率</th>
                {([1, 2] as const).map((color) => (
                  <td key={color}>
                    {rows.some((r) => r.color === color)
                      ? `${stats[color === 1 ? "black" : "white"].match.toFixed(1)}%`
                      : "—"}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">平均損失</th>
                {([1, 2] as const).map((color) => (
                  <td key={color}>
                    {rows.some((r) => r.color === color)
                      ? stats[color === 1 ? "black" : "white"].loss.toFixed(2)
                      : "—"}{" "}
                    目
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="filters">
            <button aria-pressed={major} onClick={() => filter(!major)}>
              只看失誤（{mistakeCount}）
            </button>
            <button
              className="color-filter"
              aria-label="篩選黑白"
              aria-pressed={side !== 0}
              onClick={() => setSide(((side + 1) % 3) as 0 | 1 | 2)}
            >
              {side === 0 ? (
                "雙方"
              ) : (
                <>
                  <i className={"stone c" + side} />
                  {side === 1 ? "黑棋" : "白棋"}
                </>
              )}
            </button>
            <small>{v.locked ? "對局結束後可跳轉" : "點一手回到落子前"}</small>
          </div>
          <div className="review-list">
            <div className="cols">
              <span>手數</span>
              <span>目差</span>
              <span>勝率</span>
              <span>判定</span>
            </div>
            {shown.map((row) => {
              const n = row.node.game.moves;
              const scoreDelta = row.scoreDelta ?? -row.loss;
              const g = grade(row, limits);
              return (
                <button
                  key={n}
                  aria-label={"查看第 " + n + " 手"}
                  className={"cols side-" + row.color}
                  disabled={v.locked}
                  onClick={() => v.before(row)}
                >
                  <span className="move-cell">
                    <i className={"stone c" + row.color} />
                    {n}
                  </span>
                  <span
                    className={
                      scoreDelta <= -0.05
                        ? "val-neg"
                        : scoreDelta >= 0.05
                          ? "val-pos"
                          : ""
                    }
                  >
                    {signedNumber(scoreDelta, 1)}
                  </span>
                  <span
                    className={
                      row.delta <= -0.05
                        ? "val-neg"
                        : row.delta >= 0.05
                          ? "val-pos"
                          : ""
                    }
                  >
                    {signedNumber(row.delta, 1)}%
                  </span>
                  <b className={"grade g" + g}>{names[g]}</b>
                </button>
              );
            })}
          </div>
          {!shown.length && <p>沒有失誤手。</p>}
        </>
      )}
    </section>
  );
}
