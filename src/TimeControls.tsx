import { useEffect, useState, useRef } from "react";
import { useMatch, elapsed, checkpoint, type Config } from "./store";
import { debit, type Timer } from "./clock";
export function TimeControls({
  c,
  set,
}: {
  c: Config;
  set: (c: Config) => void;
}) {
  const t = c.timer;
  function field(key: "main" | "seconds" | "periods", title: string) {
    return (
      <label>
        {title}
        <input
          type="number"
          min={key === "main" && t?.mode === "byo" ? 0 : 1}
          max={key === "periods" ? 100 : 86400}
          required
          value={t![key]}
          onChange={(e) =>
            set({ ...c, timer: { ...t!, [key]: +e.target.value } })
          }
        />
      </label>
    );
  }
  return (
    <>
      <label>
        計時方式
        <select
          value={t?.mode ?? ""}
          onChange={(e) =>
            set({
              ...c,
              timer: e.target.value
                ? {
                    mode: e.target.value as Timer["mode"],
                    main: 1800,
                    seconds: 30,
                    periods: 3,
                  }
                : undefined,
            })
          }
        >
          <option value="">不限時間</option>
          <option value="byo">基本時間＋日本讀秒</option>
          <option value="fischer">Fischer 每手加秒</option>
        </select>
      </label>
      {t && (
        <>
          {field("main", "基本時間（秒）")}
          {field(
            "seconds",
            t.mode === "byo" ? "每次讀秒（秒）" : "每手加秒（秒）",
          )}
          {t.mode === "byo" && field("periods", "讀秒次數")}
        </>
      )}
      <div className="names">
        {(["black", "white"] as const).map((k, i) => (
          <label key={k}>
            {i ? "白棋姓名" : "黑棋姓名"}
            <input
              maxLength={50}
              disabled={c.ai?.color === i + 1}
              value={c.ai?.color === i + 1 ? "KataGo" : (c[k] ?? "")}
              onChange={(e) => set({ ...c, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </>
  );
}
function display(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function Clocks({ beep }: { beep: () => void }) {
  const s = useMatch();
  const { game: g } = s;
  const [, paint] = useState(0);
  const audio = useRef(beep);
  audio.current = beep;
  useEffect(() => {
    if (!g.clocks || s.paused || g.status !== "對弈中") return;
    let last = -1;
    const handle = setInterval(() => {
      s.tick();
      const clock = debit(g.clocks![g.turn], elapsed(s));
      const sec = Math.ceil((clock.main || clock.remaining) / 1000);
      if (
        !clock.lost &&
        sec !== last &&
        sec <= 5 &&
        (!clock.main || !clock.periods)
      )
        audio.current();
      if (last !== sec) paint((i) => i + 1);
      last = sec;
    }, 150);
    const save = setInterval(checkpoint, 5000);
    return () => {
      clearInterval(handle);
      clearInterval(save);
    };
  }, [s, g]);
  if (!g.clocks) return null;
  return (
    <div className="clocks">
      {([1, 2] as const).map((color) => {
        const c =
          color === g.turn
            ? debit(g.clocks![color], elapsed(s))
            : g.clocks![color];
        return (
          <b
            key={color}
            className={
              g.turn === color
                ? (c.main || c.remaining) <= 10000
                  ? "moving urgent"
                  : "moving"
                : ""
            }
          >
            <i className={"stone c" + color} />
            {display(c.lost ? 0 : c.main || c.remaining)}
            {s.config.timer?.mode === "byo" && <small>× {c.periods}</small>}
          </b>
        );
      })}
    </div>
  );
}
