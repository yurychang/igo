import { play, start, type Game, type Size } from "./game";
import { parse, serialize, type Props, type RecordNode } from "./sgf";

export interface Position extends RecordNode {
  parent?: Position;
  children: Position[];
  game: Game;
}
function point(s: string, n: number) {
  const x = s.charCodeAt(0) - 97,
    y = s.charCodeAt(1) - 97;
  if (s.length !== 2 || x < 0 || x >= n || y < 0 || y >= n)
    throw Error("座標超出棋盤：" + s);
  return y * n + x;
}
function expand(s: string, n: number) {
  const [from, to] = s.split(":");
  const a = point(from, n);
  if (!to) return [a];
  const b = point(to, n),
    list: number[] = [];
  for (let y = Math.floor(a / n); y <= Math.floor(b / n); y++)
    for (let x = a % n; x <= b % n; x++) list.push(y * n + x);
  if (!list.length) throw Error("棋盤範圍錯誤");
  return list;
}
// 野狐的貼目以百分之一記錄，中國規則的單位是子 (375 = 3.75 子 = 7.5 目)。
// 實際貼目不會到 100，只看數值即可，棋譜經其他軟體改寫 AP 後仍認得出來
function normalizeKomi(p: Props, rule: Game["rule"]) {
  const komi = Number(p.KM?.[0]);
  if (Math.abs(komi) >= 100)
    p.KM = [String((komi / 100) * (rule === "中國" ? 2 : 1))];
}
function position(props: Props, base: Game, parent?: Position): Position {
  let game = base;
  const n = base.size;
  if (props.AB || props.AW || props.AE || props.PL) {
    const board = base.board.slice();
    for (const [color, key] of ["AE", "AB", "AW"].entries())
      for (const s of props[key] ?? [])
        for (const p of expand(s, n)) board[p] = color;
    game = {
      ...base,
      board,
      previous: undefined,
      last: undefined,
      turn: props.PL ? (props.PL[0] === "W" ? 2 : 1) : base.turn,
    };
  }
  if (props.B && props.W) throw Error("同一節點不可同時下黑白棋");
  const move = (props.B ?? props.W)?.[0];
  if (move !== undefined) {
    const action = move === "" || move === "tt" ? "pass" : point(move, n);
    game = play({ ...game, turn: props.B ? 1 : 2 }, action);
    if (game.status === "待計分") game = play(game, "resume");
  }
  const node = { game, props, parent, children: [] };
  marks(node);
  return node;
}
export class Study {
  root: Position;
  private _current: Position;
  private preferred = new WeakMap<Position, Position>();
  // 最近一次點選建議落點時自動擺上的手順 (1, 2, 3...) 與其末端
  private suggested?: { end: Position; sequence: Map<Position, number> };
  constructor(text: string) {
    const data = parse(text),
      p = data.props;
    const n = Number(p.SZ?.[0] ?? 19) as Size;
    if (p.GM && p.GM[0] !== "1") throw Error("請選擇圍棋棋譜");
    if (![9, 13, 19].includes(n)) throw Error("僅支援 9、13、19 路棋盤");
    const handicap = Number(p.HA?.[0] ?? 0);
    const initial = start(
      n,
      /japan|日本/i.test(p.RU?.[0] ?? "") ? "日本" : "中國",
      !p.AB && handicap >= 2 ? handicap : 0,
    );
    if (handicap >= 2) initial.turn = 2;
    normalizeKomi(p, initial.rule);
    this.root = this._current = position(p, initial);
    const stack: [Position, RecordNode][] = [[this.root, data]];
    while (stack.length) {
      const [parent, record] = stack.pop()!;
      for (const child of record.children) {
        const pos = position(child.props, parent.game, parent);
        parent.children.push(pos);
        stack.push([pos, child]);
      }
    }
  }
  get current() {
    return this._current;
  }
  set current(node: Position) {
    this._current = node;
    for (let p = node; p.parent; p = p.parent) this.preferred.set(p.parent, p);
    // 走到建議手順以外的分支即移除編號；沿同一分支上下切換則保留
    const end = this.suggested?.end;
    if (end && !contains(node, end) && !contains(end, node))
      this.suggested = undefined;
  }
  suggest(moves: (number | "pass")[]) {
    const previous = this.suggested;
    this.suggested = undefined;
    const sequence = new Map<Position, number>();
    for (const move of moves) {
      try {
        this.move(move);
      } catch {
        break;
      }
      sequence.set(this.current, sequence.size + 1);
    }
    this.suggested = sequence.size ? { end: this.current, sequence } : previous;
  }
  numbers() {
    return sequenceNumbers(this.current, this.suggested?.sequence);
  }
  next(node: Position = this._current): Position | undefined {
    const chosen = this.preferred.get(node);
    if (chosen && node.children.includes(chosen)) return chosen;
    return node.children[0];
  }
  forward() {
    const next = this.next();
    if (next) this.current = next;
  }
  jump(count: number) {
    let p = this._current;
    while (p.parent && p.game.moves > count) p = p.parent;
    while (p.game.moves < count) {
      const child = this.next(p);
      if (!child) break;
      p = child;
    }
    this.current = p;
  }

  setup(key: string, value: number | string) {
    this.add({
      [key]: [
        typeof value === "number" ? code(value, this.current.game.size) : value,
      ],
    });
  }
  mark(p: number, key: string, label = "") {
    const coord = code(p, this.current.game.size),
      props = this.current.props;
    for (const k of [...Object.keys(symbols), "LB"]) {
      const rest = annotations(this.current, k).filter(
        (v) => v.slice(0, 2) !== coord,
      );
      if (rest.length) props[k] = rest;
      else delete props[k];
    }
    if (key !== "erase")
      (props[key] ??= []).push(coord + (key === "LB" ? ":" + label : ""));
  }
  private add(props: Props) {
    const node = position(props, this.current.game, this.current);
    this.current.children.push(node);
    this.current = node;
  }
  move(p: number | "pass") {
    const { game, children } = this.current;
    const key = game.turn === 1 ? "B" : "W";
    const existing = children.find((c) => c.props[key] && c.game.last === p);
    if (existing) this.current = existing;
    else this.add({ [key]: [p === "pass" ? "" : code(p, game.size)] });
  }
  back() {
    this.current = this.current.parent ?? this.current;
  }
  promote() {
    const siblings = this.current.parent?.children;
    if (!siblings) return;
    const i = siblings.indexOf(this.current);
    if (i > 0) siblings.splice(i - 1, 2, this.current, siblings[i - 1]);
  }
  mainLine() {
    for (let p = this.current; p.parent; p = p.parent) {
      const siblings = p.parent.children;
      siblings.splice(siblings.indexOf(p), 1);
      siblings.unshift(p);
    }
  }
  remove() {
    const p = this.current.parent;
    if (!p) return;
    const removed = this.current;
    p.children.splice(p.children.indexOf(removed), 1);
    if (this.preferred.get(p) === removed) this.preferred.delete(p);
    this.current = p;
  }
  save() {
    return serialize({
      ...this.root,
      props: { ...this.root.props, FF: ["4"], GM: ["1"], CA: ["UTF-8"] },
    });
  }
}
// node 是否位於 from 到根節點的路徑上
function contains(from: Position, node: Position) {
  for (let p: Position | undefined = from; p; p = p.parent)
    if (p === node) return true;
  return false;
}
export function sequenceNumbers(
  current: Position,
  sequence?: ReadonlyMap<Position, number>,
): Record<number, number> | undefined {
  if (!sequence?.size) return undefined;
  const result: Record<number, number> = {};
  const seen = new Set<number>();
  let count = 0;
  for (let n: Position | undefined = current; n; n = n.parent) {
    const p = n.game.last;
    if (typeof p === "number" && !seen.has(p)) {
      seen.add(p);
      const num = sequence.get(n);
      if (num !== undefined && current.game.board[p]) {
        result[p] = num;
        count++;
      }
    }
    if (!n.game.previous) break;
  }
  return count ? result : undefined;
}
export function code(p: number, n: number) {
  return String.fromCharCode(97 + (p % n), 97 + Math.floor(p / n));
}
const symbols: Record<string, string> = { TR: "△", SQ: "□", CR: "○", MA: "×" };
function annotations(node: Position, key: string) {
  return (node.props[key] ?? []).flatMap((v) =>
    key === "LB"
      ? [v]
      : expand(v, node.game.size).map((p) => code(p, node.game.size)),
  );
}
export function marks(node: Position) {
  const result: Record<number, string> = {};
  for (const key of [...Object.keys(symbols), "LB"]) {
    for (const value of annotations(node, key)) {
      result[point(value.slice(0, 2), node.game.size)] =
        key === "LB" ? value.slice(3) : symbols[key];
    }
  }
  return result;
}
export function matchRecord(
  game: Game,
  komi: number,
  ai?: 1 | 2,
  metadata: Props = {},
) {
  let g = game;
  const steps: string[] = [];
  while (g.previous) {
    if (g.moves !== g.previous.moves) {
      steps.push(
        ";" +
          (g.previous.turn === 1 ? "B" : "W") +
          "[" +
          (typeof g.last === "number" ? code(g.last, g.size) : "") +
          "]",
      );
    }
    g = g.previous;
  }
  const props: Props = {
    ...metadata,
    SZ: [String(g.size)],
    KM: [String(komi)],
    RU: [g.rule === "中國" ? "Chinese" : "Japanese"],
  };
  if (ai) props[ai === 1 ? "PB" : "PW"] = ["KataGo"];
  const black = g.board.flatMap((v, i) => (v === 1 ? [code(i, g.size)] : []));
  if (black.length) {
    props.HA = [String(black.length)];
    props.AB = black;
  }
  if (game.status.includes("認輸"))
    props.RE = [game.turn === 1 ? "W+R" : "B+R"];
  if (game.status === "無勝負") props.RE = ["Void"];
  if (game.result) props.RE = [game.result];
  return {
    props,
    sgf:
      serialize({
        props: { FF: ["4"], GM: ["1"], CA: ["UTF-8"], ...props },
        children: [],
      }).slice(0, -1) +
      steps.reverse().join("") +
      ")",
  };
}
export function fromMatch(
  game: Game,
  komi: number,
  ai?: 1 | 2,
  metadata: Props = {},
) {
  const s = new Study(matchRecord(game, komi, ai, metadata).sgf);
  s.jump(Infinity);
  return s;
}
