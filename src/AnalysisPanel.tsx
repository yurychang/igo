import { useState, type MouseEvent, type ReactNode } from "react";
import {
  Activity,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Analysis } from "./useAnalysis";
import { coordinate } from "./coordinates";
import type { Game } from "./game";
import type { Candidate } from "./analysis";
import type { Research } from "./useResearch";
import "./analysis.css";
import { ReviewSection, type Review } from "./ReviewPanel";
export function location(p: Candidate["point"], n: number) {
  return p === "pass" ? "虛手" : coordinate(p, n);
}
const pct = (v: number) => (100 * v).toFixed(1) + "%";
const signed = (v: number) => (v > 0 ? "+" : "") + v.toFixed(1);
function Trend({
  curve,
  current,
  marks = [],
  pick,
}: {
  curve: Analysis["curve"];
  current: number;
  marks?: Review["mistakes"];
  pick?: (move: number) => void;
}) {
  const [cursor, select] = useState<number>();
  const point =
    curve.find((p) => p.move === (cursor ?? current)) ?? curve.at(-1);
  const from = curve[0]?.move ?? 0;
  const span = Math.max(1, (curve.at(-1)?.move ?? 0) - from);
  const x = (move: number) => 6 + ((move - from) * 288) / span;
  const y = (rate: number) => 6 + (1 - rate) * 68;
  function nearest(e: MouseEvent<SVGSVGElement>) {
    if (!curve.length) return;
    // 圖形可能置中留白，用 SVG 自身的座標換算
    const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    ).x;
    return curve.reduce((a, b) =>
      Math.abs(x(a.move) - pos) < Math.abs(x(b.move) - pos) ? a : b,
    ).move;
  }
  return (
    <div className="trend">
      <div className="line">
        <strong>
          <ChartNoAxesCombined size={16} />
          勝率曲線
        </strong>
        {point && (
          <span>
            第 {point.move} 手 · 黑 {pct(point.black)}
          </span>
        )}
      </div>
      <svg
        viewBox="0 0 300 80"
        role="img"
        aria-label="黑白勝率曲線"
        onMouseLeave={() => select(undefined)}
        onClick={(e) => {
          const move = nearest(e);
          if (move !== undefined) pick?.(move);
        }}
        onMouseMove={(e) => select(nearest(e))}
      >
        {[6, 40, 74].map((t) => (
          <path
            key={t}
            d={"M6 " + t + "H294"}
            stroke="var(--line)"
            strokeDasharray={t === 40 ? "4 3" : ""}
          />
        ))}
        {curve.length > 1 && current >= from && current <= from + span && (
          <path
            className="now"
            d={"M" + x(current) + " 2V78"}
            stroke="var(--text)"
            strokeWidth="1"
            opacity="0.6"
          />
        )}
        {[true, false].map((black) => (
          <g
            key={String(black)}
            stroke={black ? "var(--accent)" : "var(--muted)"}
          >
            <polyline
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
              points={curve
                .map((p) => x(p.move) + "," + y(black ? p.black : 1 - p.black))
                .join(" ")}
            />
            {point && (
              <circle
                cx={x(point.move)}
                cy={y(black ? point.black : 1 - point.black)}
                r={3.2}
                strokeWidth="2"
                fill="var(--base)"
              />
            )}
          </g>
        ))}
        {marks.map((m) => {
          const p = curve.find((v) => v.move === m.move);
          return (
            p && (
              <circle
                key={m.move}
                className={"mistake g" + m.grade}
                cx={x(p.move)}
                cy={y(p.black)}
                r={3.5}
              />
            )
          );
        })}
      </svg>
      <div className="line">
        <span>第 {from} 手</span>
        <span>綠線黑棋 · 灰線白棋</span>
        <span>第 {curve.at(-1)?.move ?? 0} 手</span>
      </div>
    </div>
  );
}
export function AnalysisPanel({
  a,
  g,
  r,
  branch,
  review,
  next,
  children,
}: {
  a: Analysis;
  g: Game;
  r: Research;
  branch: (p: Candidate["point"]) => void;
  review: Review;
  next?: { point: Candidate["point"]; color: 1 | 2 };
  children?: ReactNode;
}) {
  const f = a.frame,
    s = r.study;
  const lead = f?.lead ?? 0;
  return (
    <aside className="inspector">
      <div className="analysis-body">
        {children}
        <button
          className="live-switch"
          aria-pressed={a.on}
          disabled={!a.on && g.status !== "對弈中"}
          onClick={a.toggle}
        >
          <Activity />
          即時分析
        </button>
        <div className="line settings">
          <select
            aria-label="搜尋精度"
            value={a.preset}
            onChange={(e) => a.pick(e.target.value)}
          >
            <option value="100">快速 · 100</option>
            <option value="500">一般 · 500</option>
            <option value="3000">深度 · 3,000</option>
            <option value="0">持續分析</option>
            <option value="custom">自訂搜尋</option>
          </select>
          <select
            aria-label="分析引擎"
            title="內建運算方式套用至所有 AI 功能"
            value={a.backend}
            onChange={(e) => a.setBackend(e.target.value as typeof a.backend)}
          >
            <option value="auto">自動運算</option>
            <option value="cpu">CPU</option>
            <option value="gpu">GPU · OpenCL</option>
            <option value="custom">自訂引擎</option>
          </select>
        </div>
        {a.preset === "custom" && (
          <label>
            搜尋次數上限
            <input
              type="number"
              value={a.custom || ""}
              min={1}
              max={1000000}
              onChange={(e) => a.adjust(+e.target.value)}
            />
          </label>
        )}
        {a.on && a.error && (
          <div className="problem">
            <p>{a.error}</p>
            <button onClick={a.retry}>重新分析</button>
          </div>
        )}
        {a.on && !a.error && (
          <>
            <div className="line progress">
              <small>
                {f?.complete ? "分析完成" : f ? "分析中" : "引擎啟動中"} ·{" "}
                {a.status}
              </small>
              <span>{f?.visits.toLocaleString() ?? 0} visits</span>
            </div>
            <div className="odds">
              <div className="line">
                <strong>
                  <i className="stone c1" />黑 {f ? pct(f.black) : "—"}
                </strong>
                <strong>
                  {f ? pct(1 - f.black) : "—"} 白<i className="stone c2" />
                </strong>
              </div>
              <div className="meter">
                <div style={{ width: (f ? 100 * f.black : 50) + "%" }} />
              </div>
              <div className="line">
                <b>
                  {!f
                    ? "等待局勢評估"
                    : Math.abs(lead) < 0.05
                      ? "雙方持平"
                      : (lead > 0 ? "黑" : "白") +
                        "領先 " +
                        Math.abs(lead).toFixed(1) +
                        " 目"}
                </b>
              </div>
            </div>
          </>
        )}
        {next && (
          <p className="next-move">
            <i />
            棋譜下一手 · {next.color === 1 ? "黑" : "白"}{" "}
            {location(next.point, g.size)}
          </p>
        )}
        <Trend
          curve={review.curve.length ? review.curve : a.curve}
          current={g.moves}
          marks={review.mistakes}
          pick={review.curve.length ? review.seek : undefined}
        />
        <ReviewSection review={review} size={g.size} />
        {a.on && !a.error && (
          <>
            <div className="line choices">
              <strong>候選手 · {g.turn === 1 ? "黑" : "白"}方</strong>
              <div className="flex gap-1">
                <button
                  aria-pressed={a.metric === "rate"}
                  onClick={() => a.display("rate")}
                >
                  勝率
                </button>
                <button
                  aria-pressed={a.metric === "lead"}
                  onClick={() => a.display("lead")}
                >
                  目差
                </button>
              </div>
            </div>
            <div className="captions">
              <span>落點</span>
              <span>勝率</span>
              <span>目差</span>
              <span>搜尋</span>
            </div>
            {a.candidates.map((c, i) => (
              <button
                className="suggestion"
                key={c.point}
                onMouseEnter={() => a.hover(c)}
                onMouseLeave={() => a.hover()}
                onFocus={() => a.hover(c)}
                onBlur={() => a.hover()}
                onClick={() => {
                  a.hover();
                  branch(c.point);
                }}
              >
                <span>
                  <i
                    className={"g" + a.grades[i]}
                    title={
                      ["最佳手", "好手", "疑問手", "失誤", "大失誤"][
                        a.grades[i]
                      ]
                    }
                  />
                  {location(c.point, g.size)}
                </span>
                <span>{pct(c.rate)}</span>
                <span>{signed(c.lead)}</span>
                <span>{c.visits.toLocaleString()}</span>
              </button>
            ))}
            <p>
              {a.preview
                ? "變化預覽 · " +
                  a.preview.line.map((p) => location(p, g.size)).join(" → ")
                : "停留預覽變化，點選進入研究分支。"}
            </p>
          </>
        )}
      </div>
      {s ? (
        <div className="actions">
          <button
            disabled={!s.current.parent}
            onClick={() => r.edit(() => s.back())}
          >
            <ChevronLeft />
            上一手
          </button>
          <button
            disabled={!s.current.children.length}
            onClick={() => r.edit(() => (s.current = s.current.children[0]))}
          >
            下一手
            <ChevronRight />
          </button>
        </div>
      ) : null}
    </aside>
  );
}
