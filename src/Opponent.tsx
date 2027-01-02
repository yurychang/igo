import { useEffect, useState, useRef } from "react";
import { rankName } from "./aiHistory";
import { Bot, Settings2 } from "lucide-react";
import { defaultAI, requestFor, reply, type Settings, type Query } from "./ai";
import type { Paths, KataGo } from "../engine";
import { useMatch, type Config } from "./store";
import { forgetAnalysis } from "./useAnalysis";
import { gpuName, mac } from "./platform";

declare global {
  interface Window {
    ai: {
      warm: (settings: Settings) => void;
      generate: (q: Query, s: Settings) => ReturnType<KataGo["generate"]>;
      stop: () => void;
      cancel: () => void;
      paths: () => Promise<Paths>;
      choose: (key: keyof Paths, reset: boolean) => Promise<Paths>;
    };
  }
}
export function OpponentOptions({
  config,
  set,
}: {
  config: Config;
  set: (c: Config) => void;
}) {
  const ai = config.ai;
  const backend = useMatch((s) => s.backend);
  const [last, remember] = useState(ai ?? { ...defaultAI, backend });
  function update(changes: Partial<Settings>) {
    const next = { ...(ai ?? last), ...changes };
    remember(next);
    set({ ...config, ai: next });
  }
  return (
    <>
      <div className="options">
        <button
          type="button"
          aria-pressed={!ai}
          onClick={() => set({ ...config, ai: undefined })}
        >
          雙人對弈
        </button>
        <button type="button" aria-pressed={!!ai} onClick={() => update({})}>
          <Bot />
          AI 對弈
        </button>
      </div>
      {ai && (
        <>
          <div className="options">
            <button
              type="button"
              aria-pressed={ai.color === 2}
              onClick={() => update({ color: 2 })}
            >
              <i className="stone c1" />
              我執黑
            </button>
            <button
              type="button"
              aria-pressed={ai.color === 1}
              onClick={() => update({ color: 1 })}
            >
              <i className="stone c2" />
              我執白
            </button>
          </div>
          <EngineOptions ai={ai} update={update} />
        </>
      )}
    </>
  );
}
export function EngineOptions({
  ai,
  update,
}: {
  ai: Settings;
  update: (s: Partial<Settings>) => void;
}) {
  const [paths, show] = useState<Paths>({});
  const [error, report] = useState("");
  useEffect(() => {
    window.ai
      .paths()
      .then(show)
      .catch((e) => report(e.message));
  }, []);
  async function pick(key: keyof Paths, reset = false) {
    try {
      show(await window.ai.choose(key, reset));
      forgetAnalysis();
      report("");
    } catch (e) {
      report((e as Error).message);
    }
  }
  return (
    <div className="engineOptions">
      <label>
        棋力設定
        <select
          value={ai.rank}
          onChange={(e) =>
            update({
              rank: e.target.value,
              ...(e.target.value ? { visits: 40, threads: 2 } : {}),
            })
          }
        >
          {Array.from({ length: 29 }, (_, i) =>
            i < 20 ? 20 - i + "k" : i - 19 + "d",
          ).map((rank) => (
            <option key={rank} value={rank}>
              {rankName(rank)}（估計）
            </option>
          ))}
          <option value="">進階搜尋</option>
        </select>
      </label>
      {ai.rank ? (
        <p>模擬人類棋風，實際棋力會隨棋盤大小而變化。</p>
      ) : (
        <>
          <label>
            搜尋次數
            <input
              type="number"
              required
              min="1"
              max="1000000"
              value={ai.visits || ""}
              onChange={(e) => update({ visits: +e.target.value })}
            />
          </label>
          <label>
            搜尋執行緒
            <input
              type="number"
              required
              min="1"
              max="64"
              value={ai.threads || ""}
              onChange={(e) => update({ threads: +e.target.value })}
            />
          </label>
        </>
      )}
      <label>
        每手上限（秒）
        <input
          type="number"
          required
          min="0.1"
          max="600"
          step="0.1"
          value={ai.seconds || ""}
          onChange={(e) => update({ seconds: +e.target.value })}
        />
      </label>
      <label>
        運算方式（全域）
        <select
          value={ai.backend}
          onChange={(e) =>
            update({ backend: e.target.value as Settings["backend"] })
          }
        >
          <option value="auto">自動 · 優先 GPU</option>
          <option value="gpu">GPU · {gpuName}</option>
          <option value="cpu">CPU</option>
          <option value="custom">自訂引擎</option>
        </select>
      </label>
      {ai.backend === "gpu" && !mac && <p>首次 OpenCL 調校可能需要數分鐘。</p>}
      <details open={ai.backend === "custom" || !!paths.model}>
        <summary>自訂檔案 · 立即套用</summary>
        {(["executable", "model"] as const).map((key) => (
          <div key={key} className="pick">
            <button type="button" onClick={() => pick(key)}>
              {key === "model" ? "選擇模型" : "選擇引擎"}
            </button>
            <span title={paths[key]}>
              {paths[key]?.split(/[\\/]/).pop() ?? "內建"}
            </span>
            {paths[key] && (
              <button type="button" onClick={() => pick(key, true)}>
                重設
              </button>
            )}
          </div>
        ))}
        <p>選擇「自訂引擎」才會執行指定程式。模型套用至所有運算方式。</p>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function useOpponent(
  paused: boolean,
  sound: (captured: number) => void,
) {
  const { game, config, move, backend } = useMatch();
  const ai = config.ai;
  const turn = !!ai && game.turn === ai.color && game.status === "對弈中";
  const [failure, fail] = useState("");
  const [status, show] = useState("");
  const [note, detail] = useState("");
  const [attempt, retry] = useState(0);
  const audio = useRef(sound);
  audio.current = sound;
  useEffect(() => {
    const settings = ai ?? { ...defaultAI, backend };
    if (settings.backend === "auto" || settings.backend === "gpu")
      window.ai.warm(settings);
    else window.ai.stop();
    show("");
    detail("");
  }, [config, backend, attempt]);
  useEffect(() => {
    fail("");
    if (!ai || !turn || paused) return;
    let current = true;
    window.ai
      .generate(requestFor(game, config.komi), ai)
      .then((result) => {
        if (!current || useMatch.getState().game !== game) return;
        const action = reply(result.move, game.size);
        const { backend, version, model } = result;
        move(action, { backend, version, model });
        show(result.backend);
        detail(result.note);
        if (typeof action !== "number") return;
        const taken = useMatch.getState().game.captures[game.turn];
        audio.current(taken - game.captures[game.turn]);
      })
      .catch((e) => {
        if (current) fail(e.message.replace(/^.*?Error: /, ""));
      });
    return () => {
      current = false;
      window.ai.cancel();
    };
  }, [game, config, paused, turn, ai, move, attempt]);
  const restart = () => {
    window.ai.stop();
    retry((t) => t + 1);
  };
  return {
    turn,
    thinking: turn && !failure && !paused,
    failure,
    status,
    note,
    restart,
  };
}
export function OpponentStatus({
  state,
  settings,
}: {
  state: ReturnType<typeof useOpponent>;
  settings: () => void;
}) {
  const { config, configure } = useMatch(),
    ai = config.ai!;
  const backend =
    state.status ||
    { auto: "自動", cpu: "CPU", gpu: gpuName, custom: "自訂" }[ai.backend];
  return (
    <section className="bot">
      <div>
        <Bot size={18} />
        KataGo · {rankName(ai.rank)} · {backend}
        <button title="AI 設定" onClick={settings}>
          <Settings2 />
        </button>
      </div>
      {state.failure ? (
        <div role="alert">{state.failure}</div>
      ) : state.thinking ? (
        <p>
          思考中…
          {!state.status &&
            ai.backend !== "cpu" &&
            (mac ? " GPU 初始化中。" : " 首次 GPU 調校可能需要數分鐘。")}
        </p>
      ) : (
        state.note && <p>{state.note}</p>
      )}
      {(state.failure || state.thinking) && (
        <div>
          {state.failure && <button onClick={state.restart}>重新啟動</button>}
          {ai.backend !== "cpu" && (
            <button onClick={() => configure({ ...ai, backend: "cpu" })}>
              切換 CPU
            </button>
          )}
          {state.failure && (
            <button onClick={() => configure(undefined)}>改為雙人</button>
          )}
        </div>
      )}
    </section>
  );
}
