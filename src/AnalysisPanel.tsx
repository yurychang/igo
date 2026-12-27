import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ChartNoAxesCombined,
  Loader2,
  RotateCcw,
  Settings,
} from "lucide-react";
import type { Analysis } from "./useAnalysis";
import { coordinate } from "./coordinates";
import type { Game } from "./game";
import type { Candidate } from "./analysis";
import type { Research } from "./useResearch";
import { useRightDrag } from "./useRightDrag";
import "./analysis.css";
import { ReviewSection, ReviewSettings, type Review } from "./ReviewPanel";

export function location(p: Candidate["point"], n: number) {
  return p === "pass" ? "虛手" : coordinate(p, n);
}
const pct = (v: number) => (100 * v).toFixed(1) + "%";
const gradeLabel = (g: number) => (g >= 4 ? "大失誤" : "失誤");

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
  const clipId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const lastPicked = useRef<number | undefined>(undefined);
  const [cursor, select] = useState<number>();
  const [zoom, setZoom] = useState<[number, number] | null>(null);

  const minMove = curve[0]?.move ?? 0;
  const maxMove = curve.at(-1)?.move ?? 0;
  const fullSpan = Math.max(1, maxMove - minMove);

  useEffect(() => {
    setZoom((prev) => {
      if (!prev) return null;
      if (maxMove - minMove <= 2) return null;
      const clampedFrom = Math.max(minMove, Math.min(prev[0], maxMove - 2));
      const clampedTo = Math.min(maxMove, Math.max(prev[1], clampedFrom + 2));
      if (clampedTo - clampedFrom >= fullSpan * 0.98) return null;
      return [clampedFrom, clampedTo];
    });
  }, [minMove, maxMove, fullSpan]);

  const viewFrom = zoom ? zoom[0] : minMove;
  const viewTo = zoom ? zoom[1] : maxMove;
  const viewSpan = Math.max(1, viewTo - viewFrom);
  const pan = useRightDrag<SVGSVGElement>((svg) => {
    const scale = svg.getScreenCTM()?.a;
    if (!scale || !zoom) return;
    select(undefined);
    return (dx) => {
      const from = viewFrom - (dx * viewSpan) / (288 * scale);
      const left = Math.max(minMove, Math.min(from, maxMove - viewSpan));
      setZoom([left, left + viewSpan]);
    };
  });

  const x = (move: number) => 6 + ((move - viewFrom) * 288) / viewSpan;
  const y = (rate: number) => 6 + (1 - rate) * 68;

  const stateRef = useRef({
    minMove,
    maxMove,
    fullSpan,
    viewFrom,
    viewTo,
    viewSpan,
  });
  stateRef.current = { minMove, maxMove, fullSpan, viewFrom, viewTo, viewSpan };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function onWheel(e: WheelEvent) {
      const { minMove, maxMove, fullSpan, viewFrom, viewTo, viewSpan } =
        stateRef.current;
      if (fullSpan <= 2) return;
      e.preventDefault();
      e.stopPropagation();
      const ctm = svg!.getScreenCTM();
      const svgX = ctm
        ? new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()).x
        : 150;
      const ratio = Math.max(0, Math.min(1, (svgX - 6) / 288));

      // 橫向滾輪或 Shift+滾輪：平移
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
      if (horizontal && viewSpan < fullSpan) {
        const delta = (e.shiftKey ? e.deltaY : e.deltaX) * 0.002 * viewSpan;
        let nextFrom = viewFrom + delta;
        let nextTo = viewTo + delta;
        if (nextFrom < minMove) {
          nextTo += minMove - nextFrom;
          nextFrom = minMove;
        }
        if (nextTo > maxMove) {
          nextFrom -= nextTo - maxMove;
          nextTo = maxMove;
        }
        setZoom([Math.max(minMove, nextFrom), Math.min(maxMove, nextTo)]);
        return;
      }

      const factor = e.deltaY < 0 ? 0.78 : 1 / 0.78;
      const minSpan = Math.max(2, Math.min(fullSpan * 0.5, 6));
      const nextSpan = Math.max(minSpan, Math.min(fullSpan, viewSpan * factor));
      if (nextSpan >= fullSpan * 0.98) {
        setZoom(null);
        return;
      }
      const anchor = viewFrom + ratio * viewSpan;
      let nextFrom = anchor - ratio * nextSpan;
      let nextTo = nextFrom + nextSpan;
      if (nextFrom < minMove) {
        nextTo += minMove - nextFrom;
        nextFrom = minMove;
      }
      if (nextTo > maxMove) {
        nextFrom -= nextTo - maxMove;
        nextTo = maxMove;
      }
      setZoom([Math.max(minMove, nextFrom), Math.min(maxMove, nextTo)]);
    }
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  function nearest(clientX: number, clientY: number) {
    if (!curve.length || !svgRef.current) return;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return;
    const pos = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse()).x;
    return curve.reduce((a, b) =>
      Math.abs(x(a.move) - pos) < Math.abs(x(b.move) - pos) ? a : b,
    ).move;
  }

  function applyPick(move: number | undefined) {
    if (move === undefined || !pick) return;
    if (lastPicked.current === move) return;
    lastPicked.current = move;
    pick(move);
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !curve.length) return;
    dragging.current = true;
    lastPicked.current = undefined;
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = nearest(e.clientX, e.clientY);
    select(move);
    applyPick(move);
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const move = nearest(e.clientX, e.clientY);
    select(move);
    if (dragging.current) applyPick(move);
  }

  function endDrag() {
    dragging.current = false;
    lastPicked.current = undefined;
  }

  const displayPoint =
    curve.find((p) => p.move === (cursor ?? current)) ?? curve.at(-1);
  const activePoint = curve.find((p) => p.move === current);
  const hoverPoint =
    !dragging.current && cursor !== undefined && cursor !== current
      ? curve.find((p) => p.move === cursor)
      : undefined;

  const visibleMarks = marks.filter((m) => {
    const p = curve.find((v) => v.move === m.move);
    return p && m.move >= viewFrom - 0.5 && m.move <= viewTo + 0.5;
  });
  const activeBlackMistake = visibleMarks.some(
    (m) => m.move === current && m.color === 1,
  );
  const activeWhiteMistake = visibleMarks.some(
    (m) => m.move === current && m.color === 2,
  );
  const showNowLine =
    curve.length > 1 && current >= viewFrom && current <= viewTo;

  return (
    <div className="trend">
      <div className="line">
        <strong>
          <ChartNoAxesCombined size={16} />
          勝率曲線
        </strong>
        <span className="trend-meta">
          {displayPoint && (
            <>
              第 {displayPoint.move} 手 · 黑 {pct(displayPoint.black)}
            </>
          )}
          {zoom && (
            <button
              type="button"
              className="trend-reset"
              title="重設縮放"
              aria-label="重設縮放"
              onClick={() => setZoom(null)}
            >
              <RotateCcw size={12} />
            </button>
          )}
        </span>
      </div>
      <svg
        {...pan}
        ref={svgRef}
        viewBox="0 0 300 80"
        role="img"
        aria-label="黑白勝率曲線"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onMouseLeave={() => {
          if (!dragging.current) select(undefined);
        }}
        onDoubleClick={() => setZoom(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="2" y="0" width="296" height="80" />
          </clipPath>
        </defs>
        {[6, 40, 74].map((t) => (
          <path
            key={t}
            d={"M6 " + t + "H294"}
            stroke="var(--line)"
            strokeDasharray={t === 40 ? "4 3" : ""}
          />
        ))}
        <g clipPath={`url(#${clipId})`}>
          {hoverPoint &&
            hoverPoint.move >= viewFrom &&
            hoverPoint.move <= viewTo && (
              <path
                className="hover-line"
                d={"M" + x(hoverPoint.move) + " 4V76"}
                stroke="var(--muted)"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.55"
              />
            )}
          {showNowLine && (
            <path
              className="now"
              d={"M" + x(current) + " 2V78"}
              stroke="var(--text)"
              strokeWidth="1.2"
              opacity="0.65"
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
                  .map(
                    (p) => x(p.move) + "," + y(black ? p.black : 1 - p.black),
                  )
                  .join(" ")}
              />
              {activePoint &&
                activePoint.move >= viewFrom &&
                activePoint.move <= viewTo &&
                !(black ? activeBlackMistake : activeWhiteMistake) && (
                  <circle
                    className="now-dot"
                    cx={x(activePoint.move)}
                    cy={y(black ? activePoint.black : 1 - activePoint.black)}
                    r={3}
                    strokeWidth="2"
                    fill="var(--base)"
                  />
                )}
            </g>
          ))}
          {visibleMarks.map((m) => {
            const p = curve.find((v) => v.move === m.move);
            if (!p) return null;
            const cx = x(p.move);
            const cy = y(m.color === 1 ? p.black : 1 - p.black);
            const isCurrent = m.move === current;
            const sd =
              (m.scoreDelta > 0 ? "+" : "") + m.scoreDelta.toFixed(1) + " 目";
            return (
              <g
                key={m.move}
                className={"mistake-hit" + (isCurrent ? " is-current" : "")}
                role="button"
                aria-label={`跳至第 ${m.move} 手${gradeLabel(m.grade)}`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  select(m.move);
                  pick?.(m.move);
                }}
                onMouseEnter={() => select(m.move)}
              >
                <title>
                  {`第 ${m.move} 手 · ${m.color === 1 ? "黑" : "白"} ${gradeLabel(m.grade)} (${sd})`}
                </title>
                <circle className="hit-area" cx={cx} cy={cy} r={7} />
                <circle
                  className={
                    "mistake g" +
                    m.grade +
                    (isCurrent ? " current-mistake" : "")
                  }
                  cx={cx}
                  cy={cy}
                  r={isCurrent ? 4.6 : 3.4}
                />
              </g>
            );
          })}
        </g>
      </svg>
      <div className="line">
        <span>第 {Math.round(viewFrom)} 手</span>
        <span>綠線黑棋 · 灰線白棋</span>
        <span>第 {Math.round(viewTo)} 手</span>
      </div>
    </div>
  );
}

export function AnalysisPanel({
  a,
  g,
  r,
  review,
  disabled = false,
  children,
}: {
  a: Analysis;
  g: Game;
  r: Research;
  review: Review;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const [showSettings, toggleSettings] = useState(false);
  const f = a.frame,
    s = r.study;
  const lead = f?.lead ?? 0;
  const analyzing = a.on && !a.error && !f?.complete;
  const seek = review.locked
    ? undefined
    : review.curve.length
      ? review.seek
      : s
        ? (move: number) => r.edit(() => s.jump(move))
        : undefined;
  return (
    <aside className="inspector">
      <div className="analysis-body">
        {children}
        {disabled ? (
          <p>對局結束後可使用 AI 分析。</p>
        ) : (
          <>
            <div className="analysis-top">
              <button
                className="live-switch"
                aria-pressed={a.on}
                aria-busy={analyzing}
                disabled={!a.on && g.status !== "對弈中"}
                onClick={a.toggle}
              >
                <Activity />
                即時分析
                {analyzing && (
                  <Loader2 className="spin analyzing-icon" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className="analysis-settings-btn"
                title="分析設定"
                aria-label="分析設定"
                aria-expanded={showSettings}
                aria-pressed={showSettings}
                onClick={() => toggleSettings((v) => !v)}
              >
                <Settings />
              </button>
            </div>
            {showSettings && (
              <div
                className="analysis-settings"
                role="region"
                aria-label="分析設定"
              >
                <div className="setting-group">
                  <h4>即時分析設定</h4>
                  <label>
                    搜尋精度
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
                  </label>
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
                  <label>
                    分析引擎
                    <select
                      aria-label="分析引擎"
                      title="內建運算方式套用至所有 AI 功能"
                      value={a.backend}
                      onChange={(e) =>
                        a.setBackend(e.target.value as typeof a.backend)
                      }
                    >
                      <option value="auto">自動運算</option>
                      <option value="cpu">CPU</option>
                      <option value="gpu">GPU · OpenCL</option>
                      <option value="custom">自訂引擎</option>
                    </select>
                  </label>
                  <label>
                    盤面標示
                    <div className="metric-toggle">
                      <button
                        type="button"
                        aria-pressed={a.metric === "rate"}
                        onClick={() => a.display("rate")}
                      >
                        勝率
                      </button>
                      <button
                        type="button"
                        aria-pressed={a.metric === "lead"}
                        onClick={() => a.display("lead")}
                      >
                        目差
                      </button>
                    </div>
                  </label>
                </div>
                <ReviewSettings review={review} />
              </div>
            )}
            {a.on && a.error && (
              <div className="problem">
                <p>{a.error}</p>
                <button onClick={a.retry}>重新分析</button>
              </div>
            )}
            {a.on && !a.error && (
              <div className="odds">
                <div className="odds-row">
                  <div className="odds-side">
                    <strong>
                      <i className="stone c1" />黑 {f ? pct(f.black) : "—"}
                    </strong>
                    {f && lead >= 0.05 && (
                      <span className="lead-pill black">
                        +{lead.toFixed(1)}
                      </span>
                    )}
                  </div>
                  {f && Math.abs(lead) < 0.05 && (
                    <span className="lead-pill even">持平</span>
                  )}
                  <div className="odds-side right">
                    {f && lead <= -0.05 && (
                      <span className="lead-pill white">
                        +{Math.abs(lead).toFixed(1)}
                      </span>
                    )}
                    <strong>
                      {f ? pct(1 - f.black) : "—"} 白<i className="stone c2" />
                    </strong>
                  </div>
                </div>
                <div className="meter">
                  <div style={{ width: (f ? 100 * f.black : 50) + "%" }} />
                </div>
              </div>
            )}
            <Trend
              curve={review.curve.length ? review.curve : a.curve}
              current={g.moves}
              marks={review.mistakes}
              pick={seek}
            />
            <ReviewSection review={review} />
          </>
        )}
      </div>
    </aside>
  );
}
