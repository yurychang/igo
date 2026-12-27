import { useRef, useState, useLayoutEffect, type MouseEvent } from "react";
import type { Game } from "./game";
import { letters } from "./coordinates";
export { coordinate } from "./coordinates";
import { variation, type Candidate } from "./analysis";
export type Overlay = {
  candidates: Candidate[];
  grades?: number[];
  ownership?: number[];
  dead?: number[];
  metric: "rate" | "lead";
  preview?: Candidate;
  next?: { point: number | "pass"; color: 1 | 2 };
};
export type View = {
  coords: boolean;
  mark: boolean;
  preview: boolean;
  rotation: number;
  flip: boolean;
  numbers: number;
};
function project(p: number, n: number, v: View) {
  let x = p % n,
    y = Math.floor(p / n);
  if (v.flip) x = n - 1 - x;
  for (let i = 0; i < v.rotation; i++) [x, y] = [n - 1 - y, x];
  return y * n + x;
}
function draw(
  canvas: HTMLCanvasElement,
  g: Game,
  v: View,
  hover: number,
  marks?: Record<number, string>,
  overlay?: Overlay,
  numbers?: Record<number, number>,
) {
  const preview =
    overlay?.preview ?? overlay?.candidates.find((c) => c.point === hover);
  const base = g;
  if (preview) {
    g = variation(g, preview);
    v = { ...v, preview: false, mark: false, numbers: g.moves - base.moves };
    marks = undefined;
  }
  const side = canvas.clientWidth;
  if (!side) return;
  const pixels = Math.round(side * devicePixelRatio);
  if (canvas.width !== pixels || canvas.height !== pixels)
    canvas.width = canvas.height = pixels;
  const c = canvas.getContext("2d")!;
  const n = g.size,
    d = side / (n + 1);
  c.reset();
  c.scale(pixels / side, pixels / side);
  const xy = (p: number) =>
    [((p % n) + 1) * d, (Math.floor(p / n) + 1) * d] as const;
  function disk(x: number, y: number, r: number) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  const labels = new Map<number, number>();
  if (!preview && numbers) {
    for (const [index, num] of Object.entries(numbers))
      labels.set(Number(index), num);
  } else {
    for (
      let h: Game | undefined = g;
      h && h.moves > g.moves - v.numbers;
      h = h.previous
    ) {
      if (typeof h.last === "number" && !labels.has(h.last))
        labels.set(h.last, preview ? h.moves - base.moves : h.moves);
    }
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#62391c";
  c.strokeStyle = "#583216";
  c.font = "500 " + Math.min(d * 0.39, 16) + "px Segoe UI";
  for (let i = 1; i <= n; i++) {
    const t = i * d;
    c.lineWidth = i === 1 || i === n ? 1.65 : 1;
    c.beginPath();
    c.moveTo(d, t);
    c.lineTo(n * d, t);
    c.moveTo(t, d);
    c.lineTo(t, n * d);
    c.stroke();
    if (v.coords) {
      for (const edge of [0.45, n + 0.55]) {
        const inverted = v.rotation === 1 || v.rotation === 2;
        const column = (i: number) => letters[v.flip ? n - i : i - 1];
        const row = (i: number) => String(n + 1 - i);
        c.fillText(
          v.rotation % 2
            ? row(inverted ? n + 1 - i : i)
            : column(inverted ? n + 1 - i : i),
          t,
          edge * d,
        );
        c.fillText(
          v.rotation % 2
            ? column(v.rotation === 3 ? n + 1 - i : i)
            : row(v.rotation === 2 ? n + 1 - i : i),
          edge * d,
          t,
        );
      }
    }
  }
  const a = n === 9 ? 3 : 4,
    b = n + 1 - a,
    m = (n + 1) / 2;
  c.fillStyle = "#442615";
  for (const x of [a, m, b])
    for (const y of [a, m, b]) {
      if (n === 19 || (x === m) === (y === m))
        disk(x * d, y * d, Math.max(3, d * 0.1));
    }
  const dead = new Set(preview ? [] : overlay?.dead);
  g.board.forEach((stone, p) => {
    const ghost = !stone && p === hover && v.preview && g.status === "對弈中";
    if (!stone && !ghost) return;
    const [x, y] = xy(project(p, n, v)),
      r = d * 0.478;
    const black = (stone || g.turn) === 1;
    const fill = c.createRadialGradient(
      x - r * 0.34,
      y - r * 0.44,
      r * 0.05,
      x,
      y,
      r,
    );
    fill.addColorStop(0, black ? "#686a6d" : "#ffffff");
    fill.addColorStop(0.55, black ? "#222427" : "#f8f6f1");
    fill.addColorStop(1, black ? "#070809" : "#c0bdb6");
    c.save();
    if (ghost) c.globalAlpha = 0.44;
    if (dead.has(p)) c.globalAlpha = 0.5;
    c.shadowColor = "#28160680";
    c.shadowBlur = r * 0.32;
    c.shadowOffsetY = r * 0.18;
    c.fillStyle = fill;
    disk(x, y, r);
    c.restore();
    // 有指定編號的棋子，判為死子時仍保留手數
    if (!stone || (dead.has(p) && !numbers?.[p])) return;
    if (marks?.[p]) return;
    if (labels.has(p)) {
      c.fillStyle = black ? "white" : "black";
      c.font = "600 " + r * 0.77 + "px Segoe UI";
      c.fillText(String(labels.get(p)), x, y, r * 1.6);
    } else if (v.mark && g.last === p) {
      c.strokeStyle = black ? "#fff" : "#272727";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, r * 0.36, 0, Math.PI * 2);
      c.stroke();
    }
  });
  // 地盤以小方塊標在交叉點上，死子上的方塊表示該點歸對方
  if (!preview) {
    const territory = (p: number, black: boolean) => {
      const [x, y] = xy(project(p, n, v));
      const w = d * 0.3;
      c.fillStyle = black ? "#1b1d20" : "#fdfcf9";
      c.strokeStyle = black ? "#fff5" : "#0007";
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(x - w / 2, y - w / 2, w, w, w * 0.18);
      c.fill();
      c.stroke();
    };
    overlay?.ownership?.forEach((owner, p) => {
      if (owner && !g.board[p]) territory(p, owner > 0);
    });
    dead.forEach((p) => {
      if (!numbers?.[p]) territory(p, g.board[p] === 2);
    });
  }
  for (const [index, label] of Object.entries(marks ?? {})) {
    const p = Number(index),
      [x, y] = xy(project(p, n, v));
    if (!g.board[p]) {
      c.fillStyle = "#edb877";
      disk(x, y, d * 0.34);
    }
    c.fillStyle =
      label === "×"
        ? g.board[p] === 1
          ? "#ff8982"
          : "#c82125"
        : g.board[p] === 1
          ? "#99ffe0"
          : "#982e1b";
    c.font = "bold " + d * 0.58 + "px Segoe UI";
    c.fillText(label, x, y, d * 0.8);
  }
  if (!preview && overlay)
    overlay.candidates.forEach((m, i) => {
      if (typeof m.point !== "number") return;
      const [x, y] = xy(project(m.point, n, v));
      const grade = overlay.grades?.[i] ?? 0;
      c.fillStyle = ["#1263c0", "#137858", "#f6d576", "#ffaf69", "#ac332d"][
        grade
      ];
      disk(x, y, d * 0.47);
      c.strokeStyle = ["#b9e3ff", "#8be8c9", "#956600", "#a14b05", "#ffaaa3"][
        grade
      ];
      c.lineWidth = Math.max(1, d * 0.038);
      c.stroke();
      c.fillStyle = grade === 2 || grade === 3 ? "#301e0c" : "white";
      c.font = "bold " + Math.min(18, d * 0.325) + "px Segoe UI";
      const text =
        overlay.metric === "rate"
          ? (m.rate * 100).toFixed(1) + "%"
          : (m.lead > 0 ? "+" : "") + m.lead.toFixed(1);
      c.fillText(text, x, y, d * 0.81);
    });
  // 原棋譜的下一手：虛線圈，沒有候選手時加上半透明棋子
  const next = preview ? undefined : overlay?.next;
  if (next && typeof next.point === "number") {
    const [x, y] = xy(project(next.point, n, v));
    c.save();
    if (!overlay!.candidates.some((m) => m.point === next.point)) {
      c.globalAlpha = 0.5;
      c.fillStyle = next.color === 1 ? "#17191c" : "#ffffff";
      disk(x, y, d * 0.44);
      c.globalAlpha = 1;
    }
    c.strokeStyle = "#d6246e";
    c.lineWidth = Math.max(2, d * 0.09);
    c.setLineDash([d * 0.2, d * 0.11]);
    c.beginPath();
    c.arc(x, y, d * 0.52, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
}
export function Board({
  game,
  view,
  move,
  marks,
  numbers,
  overlay,
  fork,
}: {
  game: Game;
  view: View;
  marks?: Record<number, string>;
  numbers?: Record<number, number>;
  overlay?: Overlay;
  move: (p: number) => void;
  // AI 推薦與棋譜下一手重疊的點，滑鼠停留時讓使用者選擇走法
  fork?: { point: number; record: () => void };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(-1);
  const [onRecord, setOnRecord] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const paint = useRef(() => {});
  const choosing = fork && hover === fork.point ? fork : undefined;
  // 指向「棋譜下一手」時收起 AI 變化預覽，露出原局面
  const shown = choosing && onRecord ? -1 : hover;
  const spot = choosing && project(choosing.point, game.size, view);
  useLayoutEffect(() => {
    paint.current = () =>
      draw(ref.current!, game, view, shown, marks, overlay, numbers);
    paint.current();
  }, [game, view, shown, marks, overlay, numbers]);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const resize = new ResizeObserver(() => {
      if (canvas.width !== Math.round(canvas.clientWidth * devicePixelRatio))
        paint.current();
    });
    resize.observe(canvas, { box: "device-pixel-content-box" });
    return () => resize.disconnect();
  }, []);
  function point(e: MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect(),
      n = game.size;
    const index = (px: number) => Math.round((px * (n + 1)) / rect.width) - 1;
    const x = index(e.clientX - rect.left),
      y = index(e.clientY - rect.top);
    if (x < 0 || y < 0 || x >= n || y >= n) return -1;
    // Undo the rotation before undoing the reflection.
    let col = x,
      row = y;
    for (let i = 0; i < view.rotation; i++) [col, row] = [row, n - 1 - col];
    return row * n + (view.flip ? n - 1 - col : col);
  }
  // 選單貼著交叉點所在格的邊緣，游標移過去時不會經過其他落點
  function menuStyle(p: number) {
    const n = game.size,
      x = ((p % n) + 1) / (n + 1),
      below = Math.floor(p / n) < n / 2,
      edge = (Math.floor(p / n) + 1 + (below ? 0.5 : -0.5)) / (n + 1);
    return {
      left: x * 100 + "%",
      top: edge * 100 + "%",
      // 依橫向位置偏移，靠邊時選單仍留在棋盤內
      transform: `translate(${-x * 100}%, ${below ? 0 : -100}%)`,
    };
  }
  const leave = (to: EventTarget | null) => {
    if (to instanceof Node && menu.current?.contains(to)) return;
    setHover(-1);
    setOnRecord(false);
  };
  return (
    <>
      <canvas
        aria-label="圍棋棋盤"
        ref={ref}
        onMouseMove={(e) => {
          setHover(point(e));
          setOnRecord(false);
        }}
        onMouseLeave={(e) => leave(e.relatedTarget)}
        onClick={(e) => {
          const p = point(e);
          if (p >= 0) move(p);
        }}
      />
      {choosing && (
        <div
          className="fork"
          role="group"
          aria-label="重疊落點的走法"
          ref={menu}
          style={menuStyle(spot!)}
          onMouseLeave={(e) => {
            if (e.relatedTarget !== ref.current) leave(null);
          }}
        >
          <button
            onMouseEnter={() => setOnRecord(true)}
            onClick={() => {
              setOnRecord(false);
              choosing.record();
            }}
          >
            走棋譜下一手
          </button>
          <button
            onMouseEnter={() => setOnRecord(false)}
            onClick={() => move(choosing.point)}
          >
            擺出 AI 變化
          </button>
        </div>
      )}
    </>
  );
}
