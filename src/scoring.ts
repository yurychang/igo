import type { Game } from "./game";
function neighbors(p: number, n: number) {
  return [
    p - n,
    p + n,
    ...(p % n ? [p - 1] : []),
    ...(p % n < n - 1 ? [p + 1] : []),
  ].filter((i) => i >= 0 && i < n * n);
}
export function chain(g: Game, p: number) {
  const group = new Set([p]);
  for (const i of group)
    for (const j of neighbors(i, g.size))
      if (g.board[j] === g.board[p]) group.add(j);
  return [...group];
}
export function suggestDead(g: Game, ownership: number[], threshold = 0.6) {
  const seen = new Set<number>(),
    dead: number[] = [];
  g.board.forEach((stone, p) => {
    if (!stone || seen.has(p)) return;
    const group = chain(g, p);
    group.forEach((i) => seen.add(i));
    const opposing =
      group.reduce((v, i) => v + (ownership[i] ?? 0), 0) *
      (stone === 1 ? -1 : 1);
    if (opposing / group.length > threshold) dead.push(...group);
  });
  return dead;
}
export function score(
  g: Game,
  komi: number,
  dead: number[],
  neutral: number[],
) {
  const prisoners = g.captures.slice(),
    stones = [0, 0, 0],
    territory = [0, 0, 0];
  const board = g.board.slice();
  for (const i of dead)
    if (board[i]) {
      prisoners[3 - board[i]]++;
      board[i] = 0;
    }
  const owner = board.map(() => 0),
    seen = new Set<number>();
  board.forEach((value, p) => {
    if (value) {
      stones[value]++;
      return;
    }
    if (seen.has(p)) return;
    const empty = chain({ ...g, board }, p);
    const edge = new Set<number>();
    for (const i of empty) {
      seen.add(i);
      for (const j of neighbors(i, g.size)) if (board[j]) edge.add(board[j]);
    }
    if (edge.size !== 1 || empty.some((i) => neutral.includes(i))) return;
    const color = [...edge][0];
    territory[color] += empty.length;
    for (const i of empty) owner[i] = color;
  });
  const extra = g.rule === "中國" ? stones : prisoners;
  const black = territory[1] + extra[1],
    white = territory[2] + extra[2] + komi;
  const result =
    black === white
      ? "0"
      : (black > white ? "B+" : "W+") + Math.abs(black - white);
  const status =
    result === "0"
      ? "和棋"
      : (black > white ? "黑" : "白") + "勝 " + Math.abs(black - white) + " 目";
  return { black, white, result, status, territory, extra, owner };
}

// 對局中的地盤大多尚未封閉，改以各點的歸屬預測點目
export function estimate(
  g: Game,
  komi: number,
  ownership: number[],
  threshold: number,
  toggled: number[] = [],
) {
  const dead = new Set(suggestDead(g, ownership, 0.7));
  for (const p of toggled) {
    if (dead.has(p)) dead.delete(p);
    else dead.add(p);
  }
  const owner = g.board.map((stone, p) => {
    if (dead.has(p)) return 3 - stone;
    if (stone) return 0;
    const value = ownership[p] ?? 0;
    return Math.abs(value) < threshold ? 0 : value > 0 ? 1 : 2;
  });
  const territory = [0, 0, 0],
    extra = g.rule === "中國" ? [0, 0, 0] : g.captures.slice();
  owner.forEach((color) => color && territory[color]++);
  g.board.forEach((stone, p) => {
    if (!stone) return;
    if (g.rule === "中國") {
      if (!dead.has(p)) extra[stone]++;
    } else if (dead.has(p)) extra[3 - stone]++;
  });
  const black = territory[1] + extra[1],
    white = territory[2] + extra[2] + komi;
  return { black, white, territory, extra, owner, dead: [...dead] };
}
