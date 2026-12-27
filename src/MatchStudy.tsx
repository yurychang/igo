import { useReducer, useState } from "react";
import { RotateCcw, Scale, Undo2 } from "lucide-react";
import { Board } from "./Board";
import { EstimatePanel, useEstimate } from "./Estimate";
import { Study, type Position } from "./study";

declare global {
  interface Window {
    matchStudy: { open: (sgf: string) => void };
  }
}

// 試下的手數從 1 起算，只標目前仍在盤上的棋子
function placed(base: Position, current: Position) {
  const numbers: Record<number, number> = {};
  const seen = new Set<number>();
  for (let n = current; n !== base && n.parent; n = n.parent) {
    const p = n.game.last;
    if (typeof p !== "number" || seen.has(p)) continue;
    seen.add(p);
    if (current.game.board[p]) numbers[p] = n.game.moves - base.game.moves;
  }
  return numbers;
}

export function MatchStudy({ sgf }: { sgf: string }) {
  const [{ study, base }] = useState(() => {
    const study = new Study(sgf);
    study.jump(Infinity);
    return { study, base: study.current };
  });
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [message, tell] = useState("");
  const g = study.current.game;
  const judge = useEstimate(g, Number(study.root.props.KM?.[0] ?? 0), false);
  const count = g.moves - base.game.moves;
  function edit(action: () => void) {
    try {
      action();
      tell("");
    } catch (e) {
      tell((e as Error).message);
    }
    refresh();
  }
  return (
    <div
      className={
        localStorage.theme === "light"
          ? "shell light match-study"
          : "shell match-study"
      }
    >
      <main>
        <article>
          <div className="board">
            <Board
              game={g}
              view={{
                coords: localStorage.coords !== "off",
                mark: localStorage.mark !== "off",
                preview: localStorage.preview !== "off",
                rotation: 0,
                flip: false,
                numbers: 0,
              }}
              move={(p) => {
                if (!judge.flip(p)) edit(() => study.move(p));
              }}
              numbers={placed(base, study.current)}
              overlay={
                judge.overlay && {
                  candidates: [],
                  metric: "rate",
                  ownership: judge.overlay,
                  dead: judge.dead,
                }
              }
            />
            {message && <div role="alert">{message}</div>}
          </div>
          <footer>
            <span className="flex items-center gap-2">
              <i className={"stone c" + g.turn} />
              {g.turn === 1 ? "黑" : "白"}棋行棋
            </span>
            <span className="grow" />
            <span>試下 {count} 手</span>
            <button disabled={!count} onClick={() => edit(() => study.back())}>
              <Undo2 />
              退一手
            </button>
            <button
              disabled={!count}
              onClick={() => edit(() => (study.current = base))}
            >
              <RotateCcw />
              清除
            </button>
            <button aria-pressed={judge.on} onClick={judge.toggle}>
              <Scale />
              形勢判斷
            </button>
          </footer>
        </article>
        {/* 固定保留高度，開關與更新判斷時棋盤不移動 */}
        <div className="study-estimate">
          {judge.active && <EstimatePanel e={judge} />}
        </div>
      </main>
    </div>
  );
}
