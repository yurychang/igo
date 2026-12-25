import { BackendSelect } from "./BackendSelect";
import { useEffect, useRef, useState } from "react";
import { useMatch } from "./store";
import type { Research } from "./useResearch";
import { fromMatch, type Position } from "./study";
import { metadata } from "./records";
import { queryFor, readAnalysis } from "./analysis";
import { grade, summary, judge, type Eval, type Judgement } from "./review";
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
export function ReviewPanel({ r, close }: { r: Research; close: () => void }) {
  const { game, config, date, backend } = useMatch();
  const [study] = useState(
    () =>
      r.study ??
      fromMatch(game, config.komi, config.ai?.color, metadata(config, date)),
  );
  const [steps] = useState(() => line(study.current));
  const [visits, setVisits] = useState(30);
  const [limits, adjust] = useState<number[]>(() =>
    JSON.parse(localStorage.thresholds ?? "[1,3,6]"),
  );
  const [rows, set] = useState<Row[]>([]);
  const [busy, wait] = useState(false),
    [status, say] = useState("");
  const [cached, count] = useState(0);
  const [major, filter] = useState(false);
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
  const komi = Number(study.root.props.KM?.[0] ?? 0);
  function stop() {
    if (job.current) window.archive.cancel(job.current);
    job.current = "";
  }
  useEffect(() => stop, []);
  async function run() {
    stop();
    const id = (job.current = crypto.randomUUID());
    showEngine("");
    setSpeed(0);
    estimate(0);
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
    const evaluations = new Map<Game, Eval>();
    const output: Row[] = [];
    set([]);
    wait(true);
    count(0);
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
        set([...output]);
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
  function jump(row: Row) {
    if (!r.study && !r.loadStudy(study)) return;
    r.edit(() => (study.current = row.node.parent ?? row.node));
    close();
  }
  const stats = summary(rows);
  const valid = limits[0] > 0 && limits[0] < limits[1] && limits[1] < limits[2];
  const loc = (p: Row["move"] | undefined) =>
    typeof p === "number"
      ? coordinate(p, study.root.game.size)
      : p === "pass"
        ? "虛手"
        : "—";
  return (
    <section className="review">
      <div className="filters">
        <BackendSelect disabled={busy} />
        <small>復盤視窗開啟期間暫停即時分析</small>
      </div>
      <div className="filters">
        <select
          disabled={busy}
          aria-label="復盤精度"
          value={visits}
          onChange={(e) => {
            setVisits(+e.target.value);
            showEngine("");
            setSpeed(0);
            set([]);
            say("");
            count(0);
          }}
        >
          {[10, 30, 100, 500, 3000].map((v) => (
            <option key={v} value={v}>
              每局面 {v} 次搜尋
            </option>
          ))}
        </select>
        {busy ? (
          <button
            onClick={() => {
              stop();
              wait(false);
              say("已停止");
            }}
          >
            停止復盤
          </button>
        ) : (
          <button
            className="primary"
            onClick={run}
            disabled={!steps.length || !valid}
          >
            開始復盤
          </button>
        )}
        <button aria-pressed={major} onClick={() => filter(!major)}>
          只看失誤（{rows.filter((row) => grade(row, limits) >= 3).length}）
        </button>
      </div>
      <p>
        沿目前分支走到末手。勝率變化以行棋方的百分點（pp）表示，點選一手可回到落子前。
      </p>
      <details>
        <summary>失誤門檻（目）</summary>
        <div className="filters">
          {limits.map((value, i) => (
            <label key={i}>
              {names[i + 2]}
              <input
                type="number"
                min=".1"
                step=".1"
                value={value || ""}
                onChange={(e) => {
                  const next = limits.slice();
                  next[i] = +e.target.value;
                  adjust(next);
                  if (next[0] > 0 && next[0] < next[1] && next[1] < next[2])
                    localStorage.thresholds = JSON.stringify(next);
                }}
              />
            </label>
          ))}
        </div>
        {!valid && <p>請輸入三個由小至大的正數。</p>}
      </details>
      <div className="totals">
        <span>
          最佳手吻合率<b>{stats.match.toFixed(1)}%</b>
        </span>
        <span>
          黑平均損失
          <b>
            {rows.some((r) => r.color === 1) ? stats.black.toFixed(2) : "—"} 目
          </b>
        </span>
        <span>
          白平均損失
          <b>
            {rows.some((r) => r.color === 2) ? stats.white.toFixed(2) : "—"} 目
          </b>
        </span>
      </div>
      <div className="filters">
        <span>{status || "準備復盤"}</span>
        <progress max={steps.length || 1} value={rows.length} />
        <span>
          {rows.length} / {steps.length} 手
        </span>
        <span>快取 {cached} 局面</span>
      </div>
      <div className="filters" aria-label="復盤效能">
        <b>{engine || (cached ? "快取" : busy ? "準備引擎…" : "—")}</b>
        {speed > 0 && <span>{speed.toFixed(2)} 局面／秒</span>}
        {busy && (
          <span>
            預估剩餘{" "}
            {speed > 0 ? Math.ceil(remaining / speed) + " 秒" : "估算中…"}
          </span>
        )}
      </div>
      <div className="review-list">
        <div className="cols">
          <span>手數</span>
          <span>實戰</span>
          <span>推薦</span>
          <span>損失目數</span>
          <span>勝率變化</span>
          <span>判定</span>
        </div>
        {rows
          .filter((row) => !major || grade(row, limits) >= 3)
          .map((row) => {
            const n = row.node.game.moves;
            return (
              <button
                key={n}
                aria-label={"查看第 " + n + " 手"}
                className="cols"
                onClick={() => jump(row)}
              >
                <span>
                  {n} · {row.color === 1 ? "黑" : "白"}
                </span>
                <span>{loc(row.move)}</span>
                <span>{loc(row.best)}</span>
                <span>{row.loss.toFixed(2)}</span>
                <span>
                  {row.delta > 0 ? "+" : ""}
                  {row.delta.toFixed(1)} pp
                </span>
                <b className={"grade g" + grade(row, limits)}>
                  {names[grade(row, limits)]}
                </b>
              </button>
            );
          })}
      </div>
    </section>
  );
}
