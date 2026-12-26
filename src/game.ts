export type Color = 1 | 2;
export type Size = 9 | 13 | 19;
export type Rule = "中國" | "日本";
import type { Clock } from "./clock";
export interface Game {
  aiTurn?: import("./aiHistory").AITurn;
  clocks?: Record<Color, Clock>;
  result?: string;
  rule: Rule;
  previous?: Game;
  repeated?: boolean;
  resumed?: boolean;
  status: string;
  last?: number | "pass";
  moves: number;
  size: Size;
  board: number[];
  turn: Color;
  captures: number[];
}
export function start(size: Size, rule: Rule = "中國", handicap = 0): Game {
  const a = size === 9 ? 2 : 3,
    b = size - 1 - a,
    m = (size - 1) / 2;
  const points = [
    a * size + b,
    b * size + a,
    b * size + b,
    a * size + a,
    m * size + a,
    m * size + b,
    a * size + m,
    b * size + m,
  ];
  const board = Array(size * size).fill(0);
  if (
    !Number.isInteger(handicap) ||
    handicap === 1 ||
    handicap < 0 ||
    handicap > 9
  )
    throw Error("讓子數錯誤");
  for (const point of points.slice(0, handicap - (handicap % 2)))
    board[point] = 1;
  if (handicap % 2) board[m * size + m] = 1;
  return {
    rule,
    size,
    moves: 0,
    status: "對弈中",
    board,
    turn: handicap ? 2 : 1,
    captures: [0, 0, 0],
  };
}
function surrounded(board: number[], size: number, p: number) {
  const group = new Set([p]);
  for (const i of group) {
    const adjacent = [i - size, i + size];
    if (i % size) adjacent.push(i - 1);
    if (i % size < size - 1) adjacent.push(i + 1);
    for (const j of adjacent) {
      if (board[j] === 0) return [];
      if (board[j] === board[p]) group.add(j);
    }
  }
  return [...group];
}
export type Action = number | "pass" | "resume" | "resign" | "void";
export function play(game: Game, p: Action): Game {
  const { turn, size } = game;
  const board = game.board.slice(),
    captures = game.captures.slice();
  const next = turn === 1 ? 2 : 1;
  if (p === "resume" && game.status === "待計分")
    return { ...game, status: "對弈中", resumed: true };
  if (game.status !== "對弈中" || p === "resume") throw Error("目前無法落子");
  if (p === "void") {
    if (!game.repeated) throw Error("尚未出現循環");
    return { ...game, previous: game, status: "無勝負" };
  }
  if (p === "resign")
    return {
      ...game,
      previous: game,
      status: turn === 1 ? "白勝（黑認輸）" : "黑勝（白認輸）",
    };
  if (p === "pass")
    return {
      ...game,
      turn: next,
      moves: game.moves + 1,
      previous: game,
      last: p,
      resumed: false,
      repeated: false,
      status: !game.resumed && game.last === "pass" ? "待計分" : "對弈中",
    };
  if (!Number.isInteger(p) || p < 0 || p >= board.length)
    throw Error("棋盤範圍外");
  if (board[p]) throw Error("已有棋子");
  board[p] = turn;
  for (const i of [p - size, p + size, p - 1, p + 1]) {
    if (board[i] !== next || Math.abs((i % size) - (p % size)) > 1) continue;
    for (const j of surrounded(board, size, i)) {
      board[j] = 0;
      captures[turn]++;
    }
  }
  if (surrounded(board, size, p).length) throw Error("禁止自殺");
  let repeated = false;
  for (let old = game.previous; old; old = old.previous) {
    const prior = old.board;
    if (!board.every((v, i) => v === prior[i])) continue;
    if (game.rule === "中國") throw Error("禁止全局同形");
    if (old === game.previous) throw Error("禁止立即回提劫");
    repeated = true;
    break;
  }
  return {
    ...game,
    repeated,
    resumed: false,
    moves: game.moves + 1,
    last: p,
    previous: game,
    board,
    captures,
    turn: next,
  };
}
