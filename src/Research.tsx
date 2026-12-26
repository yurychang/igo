import { useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  GitBranch,
  FilePenLine,
  LocateFixed,
} from "lucide-react";
import { coordinate } from "./Board";
import { Winner } from "./Winner";
import type { Research } from "./useResearch";
import type { Position, Study } from "./study";
import { useRightDrag } from "./useRightDrag";

function treeRows(s: Study) {
  const rows: { p: Position; x: number; y: number }[] = [];
  const stack = [{ p: s.root, x: 0, y: 0 }];
  let y = 0;
  while (stack.length) {
    const entry = stack.pop()!;
    const { p, x } = entry;
    if (p.parent && p !== p.parent.children[0]) y++;
    rows.push({ ...entry, y });
    for (let i = p.children.length - 1; i >= 0; i--)
      stack.push({ p: p.children[i], x: x + 1, y });
  }
  return rows;
}
function title(n: Position) {
  if (n.props.B || n.props.W)
    return (
      (n.props.B ? "黑 " : "白 ") +
      (typeof n.game.last === "number"
        ? coordinate(n.game.last, n.game.size)
        : "虛手")
    );
  return n.parent ? "局面設定" : "起點";
}
function Tree({
  s,
  select,
  locate,
}: {
  s: Study;
  select: (p: Position) => void;
  locate: number;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const pan = useRightDrag<HTMLDivElement>((tree) => {
    const { scrollLeft, scrollTop } = tree;
    return (dx, dy) => tree.scrollTo(scrollLeft - dx, scrollTop - dy);
  });
  const rows = treeRows(s);
  const locations = new Map(
    rows.map(({ p, x, y }) => [p, { x: 24 + x * 44, y: 23 + y * 44 }]),
  );
  const width = 48 + 44 * Math.max(...rows.map((r) => r.x)),
    height = 46 + 44 * rows.at(-1)!.y;
  const activePath = new Set<Position>();
  for (let p: Position | undefined = s.current; p; p = p.parent)
    activePath.add(p);
  for (let p = s.next(); p; p = s.next(p)) activePath.add(p);
  const edges = rows.filter(({ p }) => p.parent);
  const passiveEdges = edges.filter(({ p }) => !activePath.has(p));
  const activeEdges = edges.filter(({ p }) => activePath.has(p));
  useLayoutEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [s.current, width, height]);
  useLayoutEffect(() => {
    if (locate)
      ref.current?.scrollIntoView({ block: "center", inline: "center" });
  }, [locate]);
  return (
    <div className="tree" aria-label="棋譜樹" {...pan}>
      <div style={{ width, height, position: "relative" }}>
        <svg width={width} height={height} aria-hidden="true">
          {passiveEdges.map(({ p }, i) => {
            const a = locations.get(p.parent!)!,
              b = locations.get(p)!;
            return (
              <path
                key={"p" + i}
                d={"M" + a.x + " " + a.y + " V" + b.y + " H" + b.x}
                fill="none"
                stroke="var(--muted)"
                strokeWidth={1.4}
              />
            );
          })}
          {activeEdges.map(({ p }, i) => {
            const a = locations.get(p.parent!)!,
              b = locations.get(p)!;
            return (
              <path
                key={"a" + i}
                d={"M" + a.x + " " + a.y + " V" + b.y + " H" + b.x}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2}
              />
            );
          })}
        </svg>
        {rows.map(({ p }, i) => {
          const { x, y } = locations.get(p)!;
          return (
            <button
              key={i}
              ref={s.current === p ? ref : null}
              aria-current={s.current === p}
              aria-label={"第 " + p.game.moves + " 手 " + title(p)}
              title={title(p) + (p.props.C ? " · " + p.props.C[0] : "")}
              className={
                "node " + (p.props.B ? "c1" : p.props.W ? "c2" : "setup")
              }
              style={{ left: x - 15, top: y - 15 }}
              onClick={() => select(p)}
            >
              {p.props.B || p.props.W ? p.game.moves : p.parent ? "◇" : "始"}
              {p.props.C && <i />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
const fields = {
  PB: "黑棋姓名",
  BR: "黑棋段位",
  PW: "白棋姓名",
  WR: "白棋段位",
  DT: "日期",
  EV: "賽事",
  RE: "結果",
};
export function Details({ r }: { r: Research }) {
  const props = r.study!.root.props;
  return (
    <>
      {Object.entries(fields).map(([key, name]) => (
        <label key={key}>
          {name}
          <input
            className="detail"
            value={props[key]?.[0] ?? ""}
            onChange={(e) =>
              r.edit(() => {
                if (e.target.value) props[key] = [e.target.value];
                else delete props[key];
              })
            }
          />
        </label>
      ))}
    </>
  );
}
const tools = {
  move: "試下",
  AB: "黑子",
  AW: "白子",
  AE: "移除",
  TR: "三角形",
  SQ: "方形",
  CR: "圓形",
  MA: "叉號",
  LB: "文字",
  erase: "清標記",
};
export function Panel({ r, details }: { r: Research; details: () => void }) {
  const s = r.study!,
    p = s.current,
    g = p.game,
    root = s.root.props;
  const [number, setNumber] = useState("");
  const [locate, find] = useState(0);
  const go = (n: Position) => r.edit(() => (s.current = n));
  const parent = p.parent;
  const siblings = parent?.children ?? [];
  return (
    <aside className="research">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          <GitBranch size={19} />
          {g.moves} 手{r.dirty ? " *" : ""}
        </span>
        <div className="flex gap-1">
          <button onClick={() => find(locate + 1)}>
            <LocateFixed />
            目前位置
          </button>
          <button onClick={details}>
            <FilePenLine />
            棋譜資訊
          </button>
        </div>
      </div>
      <div className="players" title={root.EV?.[0]}>
        {root.PB?.[0] || "黑棋"}
        <Winner won={!!root.RE?.[0]?.startsWith("B")} /> · {g.captures[1]}{" "}
        提　／　
        {root.PW?.[0] || "白棋"}
        <Winner won={!!root.RE?.[0]?.startsWith("W")} /> · {g.captures[2]} 提
      </div>
      <Tree s={s} select={go} locate={locate} />
      <div className="nav">
        <button aria-label="首手" disabled={!parent} onClick={() => go(s.root)}>
          <ChevronsLeft />
        </button>
        <button
          aria-label="上一手"
          disabled={!parent}
          onClick={() => go(parent!)}
        >
          <ChevronLeft />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (number) r.edit(() => s.jump(+number));
            setNumber("");
          }}
        >
          <input
            aria-label="跳至手數"
            placeholder={"第 " + g.moves + " 手"}
            type="number"
            min="0"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </form>
        <button
          aria-label="下一手"
          disabled={!p.children.length}
          onClick={() => r.edit(() => s.forward())}
        >
          <ChevronRight />
        </button>
        <button
          aria-label="末手"
          disabled={!p.children.length}
          onClick={() => r.edit(() => s.jump(Infinity))}
        >
          <ChevronsRight />
        </button>
      </div>
      <div className="branch">
        <button
          disabled={siblings.indexOf(p) <= 0}
          onClick={() => r.edit(() => s.promote())}
        >
          提升分支
        </button>
        <button disabled={!parent} onClick={() => r.edit(() => s.mainLine())}>
          設為主線
        </button>
        <button
          className="danger"
          disabled={!parent}
          onClick={() => {
            if (confirm("刪除目前節點和所有後續變化？"))
              r.edit(() => s.remove());
          }}
        >
          刪除分支
        </button>
      </div>
      <h3>
        研究工具{" "}
        <small>
          {g.size} 路 · {g.rule}規則{" "}
          {root.KM ? "· 貼 " + root.KM[0] + " 目" : ""}
        </small>
      </h3>
      <div className="tools">
        {Object.entries(tools).map(([key, name]) => (
          <button
            key={key}
            aria-pressed={r.tool === key}
            onClick={() => r.choose(key)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="branch my-2">
        {r.tool === "LB" ? (
          <input
            aria-label="標記文字"
            maxLength={4}
            value={r.label}
            onChange={(e) => r.setLabel(e.target.value)}
          />
        ) : (
          <select
            aria-label="行棋方"
            value={g.turn}
            onChange={(e) =>
              r.edit(() => s.setup("PL", e.target.value === "1" ? "B" : "W"))
            }
          >
            <option value="1">黑棋先行</option>
            <option value="2">白棋先行</option>
          </select>
        )}
        <button onClick={() => r.edit(() => s.move("pass"))}>虛手</button>
        <button disabled={!parent} onClick={() => r.edit(() => s.back())}>
          悔棋
        </button>
      </div>
      <textarea
        aria-label="節點註解"
        placeholder="輸入此局面的註解…"
        value={p.props.C?.[0] ?? ""}
        onChange={(e) =>
          r.edit(() => {
            if (e.target.value) p.props.C = [e.target.value];
            else delete p.props.C;
          })
        }
      />
    </aside>
  );
}
