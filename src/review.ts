import type { Color } from "./game";
export type Eval = {
  black: number;
  lead: number;
  best?: number | "pass";
  bestLead: number;
};
export function judge(
  color: Color,
  move: number | "pass",
  before: Eval,
  after: Eval,
) {
  const hit = move === before.best;
  const sign = color === 1 ? 1 : -1;
  const loss = hit ? 0 : Math.max(0, (before.bestLead - after.lead) * sign);
  return {
    color,
    move,
    hit,
    loss,
    scoreDelta: (after.lead - before.lead) * sign,
    delta: (after.black - before.black) * 100 * sign,
    best: before.best,
  };
}
export type Judgement = ReturnType<typeof judge>;
export function grade(row: Pick<Judgement, "hit" | "loss">, limits: number[]) {
  return row.hit ? 0 : 1 + limits.filter((n) => row.loss >= n).length;
}
export function summary(rows: Judgement[]) {
  function side(c: Color) {
    const own = rows.filter((r) => r.color === c);
    const count = Math.max(1, own.length);
    return {
      loss: own.reduce((v, r) => v + r.loss, 0) / count,
      match: (own.filter((r) => r.hit).length * 100) / count,
    };
  }
  return { black: side(1), white: side(2) };
}

export function candidateGrade(
  leads: number[],
  index: number,
  limits: number[],
) {
  return grade({ hit: index === 0, loss: leads[0] - leads[index] }, limits);
}
export function reviewLimits() {
  return JSON.parse(localStorage.thresholds ?? "[1,3,6]") as number[];
}
