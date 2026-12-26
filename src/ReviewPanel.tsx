import { useEffect, useRef, useState } from "react";
import { useMatch } from "./store";
import type { Research } from "./useResearch";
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
import { coordinate } from "./coordinates";
import type { Game } from "./game";

function line(p: Position) {
  const nodes: Position[] = [];
  let end = p;
  while (end.children.length) end = end.children[0];
  for (let n: Position | undefined = end; n; n = n.parent) nodes.push(n);
  return nodes
    .reverse()
    .filter(
      (n) =>
        n.game.moves > (n.parent?.game.moves ?? 0) && n.game.last !== undefined,
    );
}
const names = ["最佳手", "好手", "疑問手", "失誤", "大失誤"];
type Row = Judgement & { node: Position };
// 復盤的對象：棋譜樹，以及它所屬的實戰局面
type Subject = { study: Study; live?: Game };
type Point = { move: number; black: number };
type Saved = { visits: number; rows: Judgement[]; points: Point[] };
// 以分支末端的完整棋步、規則與貼目識別一條路線
function keyOf(end: Game, komi: number) {
  return JSON.stringify(queryFor(end, komi));
}
export function useReview(r: Research, live: Game) {
  const { config, date, backend } = useMatch();
  const [subject, setSubject] = useState<Subject>();
  const [visits, setVisits] = useState(30);
  const [limits, adjust] = useState(reviewLimits);
  const [results, set] = useState<Row[]>([]);
  const [points, plot] = useState<Point[]>([]);
  const [total, size] = useState(0);
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  const [cached, count] = useState(0);
  const job = useRef("");
  const [engine, showEngine] = useState("");
  const [speed, setSpeed] = useState(0);
  const [remaining, estimate] = useState(0);
  useEffect(
    () =>
      window.archive.subscribe((e) => {
        if (job.current === e.id) showEngine(e.status);
      }),
    [],
  );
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
    say("已停止");
  }
  useEffect(() => {
    if (busy && !valid) cancel();
  }, [busy, valid]);
  // 目前路線復盤過就直接載入，不必重算
  useEffect(() => {
    if (busy || valid) return;
    const study =
      r.study ??
      fromMatch(live, config.komi, config.ai?.color, metadata(config, date));
    const steps = line(study.current);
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
        say(`已載入上次復盤 · 每局面 ${saved.visits} 次`);
      })
      .catch((e) => say(e.message));
    return () => {
      current = false;
    };
  }, [busy, valid, live, r.study, r.study?.current]);
  function reset() {
    showEngine("");
    setSpeed(0);
    estimate(0);
    set([]);
    plot([]);
    say("");
    count(0);
  }
  async function run() {
    stop();
    const study =
      r.study ??
      fromMatch(live, config.komi, config.ai?.color, metadata(config, date));
    const steps = line(study.current);
    if (!steps.length) return say("尚無可復盤的棋步");
    const komi = Number(study.root.props.KM?.[0] ?? 0);
    const id = (job.current = crypto.randomUUID());
    reset();
    setSubject({ study, live: r.study ? r.source : live });
    size(steps.length);
    let elapsed = 0,
      computed = 0,
      lastEngine = "";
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
    const total = new Set(plan.flatMap((p) => [p.before, p.g])).size;
    const key = keyOf(steps.at(-1)!.game, komi);
    const evaluations = new Map<Game, Eval>();
    const output: Row[] = [],
      curve: Point[] = [];
    // 中途停止時，不以較短的結果蓋掉先前較完整的紀錄
    const stored = await window.archive.review(key);
    const kept = stored ? (JSON.parse(stored) as Saved).rows.length : 0;
    if (id !== job.current) return;
    wait(true);
    say("分析中");
    async function evaluate(g: Game) {
      const known = evaluations.get(g);
      if (known) return known;
      if (id !== job.current) throw Error("已停止");
      const started = performance.now();
      const {
        packet,
        cached,
        status: device,
      } = await window.archive.evaluate(id, queryFor(g, komi), visits, backend);
      if (id !== job.current) throw Error("已停止");
      if (cached) count((i) => i + 1);
      else {
        if (lastEngine !== device) {
          elapsed = 0;
          computed = 0;
          lastEngine = device ?? "";
        }
        elapsed += performance.now() - started;
        computed++;
        setSpeed((1000 * computed) / Math.max(1, elapsed));
      }
      estimate(total - evaluations.size - 1);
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
      say("復盤完成");
    } catch (e) {
      if (job.current === id) say((e as Error).message);
    } finally {
      if (job.current === id) {
        wait(false);
        stop();
      }
    }
  }
  // 跳到復盤過的局面；目前棋譜不是復盤時那一棵時，沿相同棋步走過去
  function go(node: Position) {
    if (!subject) return;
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
    total: valid ? total : 0,
    busy,
    message: valid || busy ? message : "",
    cached: valid ? cached : 0,
    engine,
    speed,
    remaining,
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
        grade: grade(row, limits),
      })),
  };
}
export type Review = ReturnType<typeof useReview>;
function ordered(limits: number[]) {
  return limits[0] > 0 && limits[0] < limits[1] && limits[1] < limits[2];
}
export function ReviewSection({
  review: v,
  size,
}: {
  review: Review;
  size: number;
}) {
  const [major, filter] = useState(true);
  const { rows, limits, busy } = v;
  const stats = summary(rows);
  const valid = ordered(limits);
  const shown = rows.filter((row) => !major || grade(row, limits) >= 3);
  const loc = (p: Row["move"] | undefined) =>
    typeof p === "number" ? coordinate(p, size) : p === "pass" ? "虛手" : "—";
  return (
    <section className="review">
      <div className="filters">
        <strong>全局復盤</strong>
        <select
          disabled={busy}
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
        {busy ? (
          <button onClick={v.cancel}>停止復盤</button>
        ) : (
          <button className="primary" onClick={v.run} disabled={!valid}>
            開始復盤
          </button>
        )}
      </div>
      {(v.message || busy) && (
        <>
          <div className="filters">
            <span>{v.message}</span>
            {(busy || rows.length < v.total) && (
              <progress max={v.total || 1} value={rows.length} />
            )}
            <span>
              {rows.length} / {v.total} 手
            </span>
          </div>
          <div className="filters" aria-label="復盤效能">
            <b>{v.engine || (v.cached ? "快取" : busy ? "準備引擎…" : "—")}</b>
            {v.speed > 0 && <span>{v.speed.toFixed(2)} 局面／秒</span>}
            {busy && (
              <span>
                預估剩餘{" "}
                {v.speed > 0
                  ? Math.ceil(v.remaining / v.speed) + " 秒"
                  : "估算中…"}
              </span>
            )}
            <span>快取 {v.cached} 局面</span>
          </div>
        </>
      )}
      {busy && <p>復盤期間暫停實戰與即時分析。</p>}
      {rows.length > 0 && (
        <>
          <div className="totals">
            <span>
              最佳手吻合率<b>{stats.match.toFixed(1)}%</b>
            </span>
            <span>
              黑平均損失
              <b>
                {rows.some((r) => r.color === 1) ? stats.black.toFixed(2) : "—"}{" "}
                目
              </b>
            </span>
            <span>
              白平均損失
              <b>
                {rows.some((r) => r.color === 2) ? stats.white.toFixed(2) : "—"}{" "}
                目
              </b>
            </span>
          </div>
          <div className="filters">
            <button aria-pressed={major} onClick={() => filter(!major)}>
              只看失誤（{v.mistakes.length}）
            </button>
            <small>點一手回到落子前</small>
          </div>
          <div className="review-list">
            <div className="cols">
              <span>手數</span>
              <span>實戰</span>
              <span>推薦</span>
              <span>損失</span>
              <span>勝率 pp</span>
              <span>判定</span>
            </div>
            {shown.map((row) => {
              const n = row.node.game.moves;
              return (
                <button
                  key={n}
                  aria-label={"查看第 " + n + " 手"}
                  className="cols"
                  onClick={() => v.before(row)}
                >
                  <span>
                    {n} · {row.color === 1 ? "黑" : "白"}
                  </span>
                  <span>{loc(row.move)}</span>
                  <span>{loc(row.best)}</span>
                  <span>{row.loss.toFixed(2)}</span>
                  <span>
                    {row.delta > 0 ? "+" : ""}
                    {row.delta.toFixed(1)}
                  </span>
                  <b className={"grade g" + grade(row, limits)}>
                    {names[grade(row, limits)]}
                  </b>
                </button>
              );
            })}
          </div>
          {!shown.length && <p>沒有失誤手。</p>}
        </>
      )}
      <details>
        <summary>失誤門檻（目）</summary>
        {limits.map((value, i) => (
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
        {!valid && <p>請輸入三個由小至大的正數。</p>}
      </details>
    </section>
  );
}
