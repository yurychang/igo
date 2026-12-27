import type { ReactNode } from "react";
import type { Game } from "./game";
import { Winner } from "./Winner";

// SGF 的 RE 值轉成顯示文字
export function resultText(re?: string) {
  if (!re) return;
  if (re === "Void") return "無勝負";
  if (re === "0") return "和棋";
  const [winner, margin] = re.split("+");
  const name = winner === "B" ? "黑勝" : "白勝";
  if (margin === "R")
    return name + (winner === "B" ? "（白" : "（黑") + "認輸）";
  return Number(margin) ? name + " " + margin + " 目" : name;
}

export function MatchInfo({
  game: g,
  status,
  komi,
  handicap,
  names,
  won,
  current,
  title,
  children,
}: {
  game: Game;
  status?: string;
  komi?: number | string;
  handicap: number;
  names: [string, string];
  won: [boolean, boolean];
  current?: number;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <section className="match-info" aria-label="對局資訊" title={title}>
      <div className="meta">
        {status && <em>{status}</em>}
        <span>
          {g.size} × {g.size}
        </span>
        <span>{g.rule}規則</span>
        {komi !== undefined && <span>貼 {komi} 目</span>}
        {handicap > 0 && <span>讓 {handicap} 子</span>}
      </div>
      <div className="versus">
        {([1, 2] as const).map((color) => (
          <div
            key={color}
            className={"player " + (color === current ? "current" : "")}
          >
            <i className={"stone c" + color} />
            <div className="name">
              <strong title={names[color - 1]}>{names[color - 1]}</strong>
              <Winner won={won[color - 1]} />
            </div>
            <span>
              提子 <b>{g.captures[color]}</b>
            </span>
          </div>
        ))}
      </div>
      {children}
    </section>
  );
}
