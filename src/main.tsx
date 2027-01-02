import { useUpdates, SoftwareUpdate } from "./SoftwareUpdate";
import { BackendSelect } from "./BackendSelect";
import logo from "../build/icon.png";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Plus,
  Undo2,
  SkipForward,
  Flag,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Settings,
  RotateCw,
  FlipHorizontal2,
  Users,
  X,
  Minus,
  Square,
  Copy,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Focus,
  LibraryBig,
  CloudDownload,
  Scale,
  FolderOpen,
  Save,
  SaveAll,
  GitBranch,
  ArrowLeft,
  CornerUpRight,
  Activity,
  Loader2,
} from "lucide-react";
import { useMatch, type Config } from "./store";
import { Board, coordinate } from "./Board";
import type { Action } from "./game";
import "./style.css";
import "./phase5.css";
import { Clocks, TimeControls } from "./TimeControls";
import { useScore } from "./Adjudication";
import { ReviewTotals, useReview } from "./ReviewPanel";
import { useEstimate, EstimatePanel } from "./Estimate";
import { Library } from "./Library";
import { Foxwq } from "./Foxwq";
import { MatchInfo, resultText } from "./MatchInfo";

declare global {
  interface Window {
    win?: {
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      isMaximized: () => Promise<boolean>;
      subscribe: (cb: (maximized: boolean) => void) => () => void;
    };
    gpu?: {
      subscribe: (
        cb: (state: "init" | "ready" | "failed") => void,
      ) => () => void;
    };
  }
}

function Modal({
  locked = false,
  title,
  close,
  children,
}: {
  locked?: boolean;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
    >
      <div className="dialog-heading flex items-center justify-between mb-5">
        <h2>{title}</h2>
        <button disabled={locked} aria-label="關閉" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
import {
  OpponentOptions,
  EngineOptions,
  OpponentStatus,
  useOpponent,
} from "./Opponent";
import { undoTarget } from "./ai";
function AISettings({ close }: { close: () => void }) {
  const { config, configure } = useMatch();
  const [settings, set] = useState(config.ai!);
  return (
    <Modal title="AI 設定" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          configure(settings);
          close();
        }}
      >
        <EngineOptions
          ai={settings}
          update={(change) => set({ ...settings, ...change })}
        />
        <button className="primary w-full mt-4">套用並重新啟動</button>
      </form>
    </Modal>
  );
}
function Setup({ close }: { close: () => void }) {
  const { config, newGame, game } = useMatch();
  const [c, set] = useState<Config>(config);
  return (
    <Modal title="新對局" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          newGame(c);
          close();
        }}
      >
        <OpponentOptions config={c} set={set} />
        <p>棋盤大小</p>
        <div className="flex gap-2 my-3">
          {([9, 13, 19] as const).map((size) => (
            <button
              type="button"
              key={size}
              aria-pressed={c.size === size}
              className="flex-1"
              onClick={() => set({ ...c, size })}
            >
              {size} 路
            </button>
          ))}
        </div>
        <label>
          規則
          <select
            value={c.rule}
            onChange={(e) =>
              set({
                ...c,
                rule: e.target.value as Config["rule"],
                komi: e.target.value === "中國" ? 7.5 : 6.5,
              })
            }
          >
            <option>中國</option>
            <option>日本</option>
          </select>
        </label>
        <label>
          貼目
          <input
            required
            type="number"
            step=".5"
            value={c.komi}
            onChange={(e) => set({ ...c, komi: Number(e.target.value) })}
          />
        </label>
        <label>
          讓子
          <select
            value={c.handicap}
            onChange={(e) => set({ ...c, handicap: +e.target.value })}
          >
            {[0, 2, 3, 4, 5, 6, 7, 8, 9].map((h) => (
              <option key={h} value={h}>
                {h ? h + " 子" : "無"}
              </option>
            ))}
          </select>
        </label>
        <TimeControls c={c} set={set} />
        {game.moves > 0 && <p className="my-4">開始新局會取代目前棋局。</p>}
        <button className="primary w-full mt-4">開始對弈</button>
      </form>
    </Modal>
  );
}
import { Panel, Details } from "./Research";
import { useResearch, finished } from "./useResearch";
import { marks, matchRecord } from "./study";
import { MatchStudy } from "./MatchStudy";
import { gpuName, mac, shortcut } from "./platform";
import { useAnalysis } from "./useAnalysis";
import { AnalysisPanel, AnalysisSettings } from "./AnalysisPanel";
import { countdownBeep, stoneSound } from "./sound";
function App() {
  const updates = useUpdates();
  const [installing, lockSettings] = useState(false);
  const { game: live, config, move, undo } = useMatch();
  const [modal, setModal] = useState("");
  const [light, setLight] = useState(localStorage.theme === "light");
  const [sound, setSound] = useState(localStorage.sound !== "off");
  const [collapsed, collapse] = useState(false);
  const [view, change] = useState({
    coords: localStorage.coords !== "off",
    mark: localStorage.mark !== "off",
    preview: localStorage.preview !== "off",
    rotation: 0,
    flip: false,
    numbers: [5, 10, 99999].includes(+localStorage.numbers)
      ? +localStorage.numbers
      : 0,
  });
  useEffect(() => {
    localStorage.sound = sound ? "on" : "off";
    for (const k of ["coords", "mark", "preview"] as const)
      localStorage[k] = view[k] ? "on" : "off";
    localStorage.numbers = String(view.numbers);
  }, [view, sound]);
  const [message, tell] = useState("");
  const [gpuNotice, setGpuNotice] = useState("");
  const [maximized, setMaximized] = useState(false);
  const timer = useRef<number>(0);
  const gpuTimer = useRef<number>(0);
  const wheel = useRef(0);
  useEffect(() => {
    window.win
      ?.isMaximized()
      .then(setMaximized)
      .catch(() => {});
    return window.win?.subscribe(setMaximized);
  }, []);
  useEffect(() => {
    const labels = {
      init: "GPU 初始化中…",
      ready: `GPU 初始化完成（${gpuName}）`,
      failed: "GPU 不可用，已改用 CPU",
    } as const;
    return window.gpu?.subscribe((state) => {
      clearTimeout(gpuTimer.current);
      setGpuNotice(labels[state]);
      gpuTimer.current = window.setTimeout(
        () => setGpuNotice(""),
        state === "failed" ? 3500 : 2800,
      );
    });
  }, []);
  const id = useMatch((state) => state.id);
  const close = () => setModal("");
  function notify(msg: string) {
    clearTimeout(timer.current);
    tell(msg);
    timer.current = window.setTimeout(() => tell(""), 3500);
  }
  const r = useResearch(live, config.komi, notify, config.ai?.color);
  const s = r.study;
  const g = s?.current.game ?? live;
  const active = g.status === "對弈中";
  // 對局結束前不能從實戰切進研究模式，只能另開對局研究視窗
  const locked = !finished(live);
  const review = useReview(r, live);
  const paused =
    !!s ||
    review.busy ||
    ["new", "ai", "library", "foxwq", "settings"].includes(modal);
  const scoring = !s && live.status === "待計分";
  const tally = useScore();
  useEffect(() => {
    if (review.busy || scoring) window.ai.stop();
  }, [review.busy, scoring]);
  useEffect(() => {
    useMatch.getState().pause(paused);
  }, [paused]);
  useEffect(() => {
    const fn = (e: Event) =>
      notify("自動儲存失敗：" + (e as CustomEvent).detail);
    window.addEventListener("save-error", fn);
    return () => window.removeEventListener("save-error", fn);
  }, []);
  const seen = useRef({ id, status: live.status });
  useEffect(() => {
    const prior = seen.current;
    seen.current = { id, status: live.status };
    if (prior.id !== id || prior.status === live.status || !finished(live) || s)
      return;
    r.enter();
    notify("對局結束：" + live.status + "，已進入研究模式");
  }, [id, live]);
  const bot = useOpponent(paused, (captured) => {
    if (sound) stoneSound(captured);
  });
  const backend = useMatch((state) => state.backend);
  useEffect(() => {
    window.analysis.warm(backend);
  }, [backend]);
  const komi = s ? Number(s.root.props.KM?.[0] ?? 0) : config.komi;
  // 對局結束前停用 AI 分析 (即時分析、全局復盤)
  const noAI = !s && locked;
  const a = useAnalysis(g, komi, s?.current, review.busy || noAI);
  // 回到進行中的實戰就關閉分析，下一局重新開啟時再復盤
  useEffect(() => {
    if (noAI && a.on) a.toggle();
  }, [noAI, a.on]);
  // 分析開著時開啟另一份棋譜，比照按下「AI 分析」復盤
  useEffect(() => {
    if (a.on && s && !r.source) review.run();
  }, [s]);
  const [settings, showSettings] = useState(false);
  const analyzing = a.on && !a.error && (review.busy || !a.frame?.complete);
  function toggleAnalysis() {
    if (a.on) review.cancel();
    else review.run();
    a.toggle();
  }
  const liveOwnership =
    a.on && !a.error && a.frame?.ownership.length === g.board.length
      ? a.frame.ownership
      : undefined;
  const judge = useEstimate(
    g,
    komi,
    review.busy || scoring || tally.busy,
    a.on && !noAI && !a.error,
    liveOwnership,
  );
  const [width, resize] = useState(() =>
    Math.max(335, Math.min(560, Number(localStorage.dockWidth) || 370)),
  );
  const allowOverlay = (!s || r.tool === "move") && active;
  const recorded = a.panel || a.on ? r.next : undefined;
  const next = recorded && {
    point: recorded.game.last!,
    color: recorded.props.B ? (1 as const) : (2 as const),
  };
  function act(a: Action) {
    if (bot.turn) return;
    try {
      move(a);
      tell("");
    } catch (error) {
      tell((error as Error).message);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => tell(""), 1800);
      return;
    }
    if (typeof a !== "number") return;
    judge.close();
    const taken = useMatch.getState().game.captures[live.turn];
    if (sound) stoneSound(taken - live.captures[live.turn]);
  }
  const turn = g.turn === 1 ? "黑" : "白";
  const controls = (
    <div className="actions">
      <button
        disabled={!undoTarget(g, config.ai?.color)}
        onClick={() => {
          undo();
          tell("");
        }}
      >
        <Undo2 />
        悔棋
      </button>
      {g.status === "待計分" ? (
        <button className="primary" onClick={() => act("resume")}>
          恢復對弈
        </button>
      ) : (
        <button disabled={!active || bot.turn} onClick={() => act("pass")}>
          <SkipForward />
          虛手
        </button>
      )}
      <button
        disabled={!active || bot.turn}
        className="danger"
        onClick={() => setModal("resign")}
      >
        <Flag />
        認輸
      </button>
    </div>
  );
  return (
    <div className={"shell" + (light ? " light" : "") + (mac ? " mac" : "")}>
      <header className="titlebar">
        <div className="titlebar-brand">
          <img className="brand-icon" src={logo} alt="" />
          <strong>iGo</strong>
          <b>圍棋</b>
          {r.fileName && (
            <span className="doc-name">
              {r.dirty ? "* " : ""}
              {r.fileName}
            </span>
          )}
          <span className="mode">
            <Users />
            {s ? "研究模式" : config.ai ? "AI 對弈" : "本機雙人對弈"}
          </span>
        </div>
        <div className="grow" />
        {!mac && (
          <div className="win-controls">
            <button
              type="button"
              aria-label="最小化"
              title="最小化"
              onClick={() => window.win?.minimize()}
            >
              <Minus />
            </button>
            <button
              type="button"
              aria-label={maximized ? "還原" : "最大化"}
              title={maximized ? "還原" : "最大化"}
              onClick={() => window.win?.maximize()}
            >
              {maximized ? <Copy /> : <Square />}
            </button>
            <button
              type="button"
              className="win-close"
              aria-label="關閉視窗"
              title="關閉視窗"
              onClick={() => window.win?.close()}
            >
              <X />
            </button>
          </div>
        )}
      </header>
      <main>
        <nav className="rail" aria-label="主工具列">
          <div className="rail-group">
            <button
              className="primary rail-primary"
              title="新對局"
              aria-label="新對局"
              onClick={() => {
                r.leave();
                setModal("new");
              }}
            >
              <Plus />
            </button>
            {s ? (
              <button
                className="rail-mode active"
                title="返回實戰"
                aria-label="返回實戰"
                onClick={r.leave}
              >
                <ArrowLeft />
              </button>
            ) : (
              <button
                className="rail-mode"
                title={locked ? "研究模式（對局結束後可用）" : "研究模式"}
                aria-label="研究模式"
                disabled={locked}
                onClick={r.enter}
              >
                <GitBranch />
              </button>
            )}
            {!s && r.resume && (
              <button
                title={locked ? "繼續研究（對局結束後可用）" : "繼續研究"}
                aria-label="繼續研究"
                disabled={locked}
                onClick={r.resume}
              >
                <CornerUpRight />
              </button>
            )}
          </div>
          <div className="rail-sep" />
          <div className="rail-group" role="group" aria-label="棋譜與檔案">
            <button
              title="棋譜庫"
              aria-label="棋譜庫"
              onClick={() => setModal("library")}
            >
              <LibraryBig />
            </button>
            <button
              title="野狐匯入"
              aria-label="野狐匯入"
              onClick={() => setModal("foxwq")}
            >
              <CloudDownload />
            </button>
            <button
              title={`開啟棋譜 (${shortcut("O")})`}
              aria-label="開啟棋譜"
              aria-keyshortcuts={`${mac ? "Meta" : "Control"}+O`}
              disabled={r.busy}
              onClick={() => r.open()}
            >
              <FolderOpen />
            </button>
            <button
              title={`儲存棋譜 (${shortcut("S")})`}
              aria-label="儲存棋譜"
              aria-keyshortcuts={`${mac ? "Meta" : "Control"}+S`}
              className={s && r.dirty ? "unsaved" : ""}
              disabled={r.busy}
              onClick={() => r.save()}
            >
              <Save />
            </button>
            {s && (
              <button
                title={`另存新檔 (${shortcut("S", true)})`}
                aria-label="另存新檔"
                disabled={r.busy}
                onClick={() => r.save(true)}
              >
                <SaveAll />
              </button>
            )}
          </div>
          <div className="grow" />
          <div className="rail-group">
            <button
              title={sound ? "關閉音效" : "開啟音效"}
              aria-label={sound ? "關閉音效" : "開啟音效"}
              onClick={() => setSound(!sound)}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              title="切換主題"
              aria-label="切換主題"
              onClick={() => {
                localStorage.theme = light ? "dark" : "light";
                setLight(!light);
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            <button
              className={updates?.phase === "ready" ? "update-ready" : ""}
              title="棋盤設定"
              aria-label="棋盤設定"
              onClick={() => setModal("settings")}
            >
              <Settings />
            </button>
          </div>
        </nav>
        <article
          className={live.clocks ? "timed" : ""}
          onWheel={(e) => {
            if (!s) return;
            // 觸控板會送出多個小位移，累積到一定量才走一手
            wheel.current += e.deltaY;
            if (Math.abs(wheel.current) < 50) return;
            // 預設往下滾是下一手
            const forward =
              wheel.current > 0 !== (localStorage.wheel === "reverse");
            wheel.current = 0;
            r.edit(() => {
              if (forward) s.forward();
              else s.back();
            });
          }}
        >
          <div className="board">
            <Board
              game={g}
              view={
                (!s && bot.turn) || (s && r.tool !== "move")
                  ? { ...view, preview: false }
                  : view
              }
              move={
                scoring
                  ? tally.toggle
                  : (p) => {
                      if ((!s || r.tool === "move") && judge.flip(p)) return;
                      const cand =
                        s && allowOverlay && a.on
                          ? a.candidates.find((c) => c.point === p)
                          : undefined;
                      if (cand) {
                        a.hover();
                        r.branch(cand.line.length ? cand.line : [p]);
                        return;
                      }
                      if (s) r.point(p);
                      else act(p);
                    }
              }
              overlay={
                scoring
                  ? {
                      metric: "rate",
                      candidates: [],
                      dead: tally.dead,
                      ownership: tally.result!.owner.map((c) =>
                        c === 1 ? 1 : c === 2 ? -1 : 0,
                      ),
                    }
                  : a.on || judge.overlay || next
                    ? {
                        candidates: allowOverlay ? a.candidates : [],
                        grades: a.grades,
                        preview: a.preview,
                        metric: a.metric,
                        ownership: judge.overlay,
                        dead: judge.dead,
                        next,
                      }
                    : undefined
              }
              marks={scoring ? tally.marks : s ? marks(s.current) : undefined}
              numbers={scoring ? undefined : r.numbers}
            />
            {message && <div role="alert">{message}</div>}
          </div>
          {gpuNotice && (
            <div className="gpu-toast" role="status" aria-live="polite">
              {gpuNotice}
            </div>
          )}
          {live.clocks && (
            <Clocks
              beep={() => {
                if (sound && localStorage.countdown !== "off") countdownBeep();
              }}
            />
          )}
          <footer
            className={!s && !scoring && collapsed ? "with-controls" : ""}
          >
            <span className="mr-3">第 {g.moves} 手</span>
            <span className="flex items-center gap-2">
              <i className={"stone c" + g.turn} />
              {r.ending
                ? live.status
                : !s && bot.thinking
                  ? "AI 思考中…"
                  : active
                    ? turn + "棋行棋"
                    : g.status}
            </span>
            <span className="grow" />
            {r.trial && (
              <button className="primary end-trial" onClick={r.endTrial}>
                結束試下
              </button>
            )}
            {!s && !scoring && collapsed && controls}
            {judge.active && <EstimatePanel e={judge} />}
            {!scoring && (
              <button
                title="形勢判斷"
                aria-label="形勢判斷"
                disabled={review.busy}
                aria-pressed={judge.on}
                onClick={judge.toggle}
              >
                <Scale />
              </button>
            )}
            <button
              title="旋轉棋盤"
              onClick={() =>
                change({ ...view, rotation: (view.rotation + 1) % 4 })
              }
            >
              <RotateCw />
            </button>
            <button
              title="鏡射棋盤"
              onClick={() =>
                change({
                  ...view,
                  rotation: (4 - view.rotation) % 4,
                  flip: !view.flip,
                })
              }
            >
              <FlipHorizontal2 />
            </button>
            <button
              title="顯示座標"
              onClick={() => change({ ...view, coords: !view.coords })}
            >
              <Focus />
            </button>
          </footer>
        </article>
        {scoring ? (
          tally.panel
        ) : (
          <>
            <button
              className="fold"
              title={collapsed ? "展開面板" : "收合面板"}
              onClick={() => collapse(!collapsed)}
            >
              {collapsed ? <ChevronLeft /> : <ChevronRight />}
            </button>
            {!collapsed && (
              <div className="dock" style={{ width }}>
                <div
                  className="handle"
                  onLostPointerCapture={() =>
                    (localStorage.dockWidth = String(width))
                  }
                  onPointerDown={(e) =>
                    e.currentTarget.setPointerCapture(e.pointerId)
                  }
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      resize(
                        Math.max(
                          335,
                          Math.min(
                            560,
                            window.innerWidth - e.clientX,
                            window.innerWidth - 510,
                          ),
                        ),
                      );
                  }}
                />
                {s && (
                  <MatchInfo
                    game={g}
                    status={resultText(s.root.props.RE?.[0])}
                    komi={s.root.props.KM?.[0]}
                    handicap={Number(s.root.props.HA?.[0] ?? 0)}
                    names={[
                      s.root.props.PB?.[0] || "黑棋",
                      s.root.props.PW?.[0] || "白棋",
                    ]}
                    won={[
                      !!s.root.props.RE?.[0]?.startsWith("B"),
                      !!s.root.props.RE?.[0]?.startsWith("W"),
                    ]}
                    current={g.turn}
                    title={s.root.props.EV?.[0]}
                  >
                    <ReviewTotals review={review} />
                  </MatchInfo>
                )}
                {s && (
                  <div className="tabs" role="tablist">
                    <button
                      role="tab"
                      aria-selected={a.panel}
                      onClick={() => a.show(true)}
                    >
                      AI 分析
                    </button>
                    <button
                      role="tab"
                      aria-selected={!a.panel}
                      onClick={() => a.show(false)}
                    >
                      棋譜樹
                    </button>
                  </div>
                )}
                {s && !a.panel ? (
                  <Panel r={r} details={() => setModal("details")} />
                ) : (
                  <AnalysisPanel
                    a={a}
                    g={g}
                    r={r}
                    review={review}
                    disabled={noAI}
                  >
                    {!s && (
                      <MatchInfo
                        game={g}
                        status={g.status}
                        komi={config.komi}
                        handicap={config.handicap}
                        names={
                          [1, 2].map((color) =>
                            config.ai?.color === color
                              ? "KataGo"
                              : color === 1
                                ? config.black || "黑棋"
                                : config.white || "白棋",
                          ) as [string, string]
                        }
                        won={[
                          g.status.startsWith("黑勝"),
                          g.status.startsWith("白勝"),
                        ]}
                        current={active ? g.turn : undefined}
                      >
                        {!noAI && <ReviewTotals review={review} />}
                        {config.ai && (
                          <OpponentStatus
                            state={bot}
                            settings={() => setModal("ai")}
                          />
                        )}
                        {g.repeated && active && (
                          <button onClick={() => setModal("void")}>
                            循環局面 · 判定無勝負
                          </button>
                        )}
                        {g.status === "待計分" && <p>雙方已虛手。</p>}
                      </MatchInfo>
                    )}
                  </AnalysisPanel>
                )}
                {settings && !noAI && (
                  <AnalysisSettings
                    a={a}
                    review={review}
                    onClose={() => showSettings(false)}
                  />
                )}
                <div className="dock-bottom">
                  {!s && controls}
                  <div className="tools-row">
                    {!s && locked && (
                      <button
                        onClick={() =>
                          window.matchStudy.open(
                            matchRecord(live, config.komi, config.ai?.color)
                              .sgf,
                          )
                        }
                      >
                        <ExternalLink />
                        對局研究
                      </button>
                    )}
                    {!noAI && (
                      <>
                        <button
                          className="live-switch"
                          aria-pressed={a.on}
                          aria-busy={analyzing}
                          onClick={toggleAnalysis}
                        >
                          <Activity />
                          AI 分析
                          {analyzing && (
                            <Loader2
                              className="spin analyzing-icon"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <button
                          type="button"
                          className="analysis-settings-btn"
                          title="分析設定"
                          aria-label="分析設定"
                          aria-expanded={settings}
                          aria-pressed={settings}
                          onClick={() => showSettings((v) => !v)}
                        >
                          <Settings />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      {modal === "library" && (
        <Modal title="棋譜庫" close={close}>
          <Library r={r} close={close} />
        </Modal>
      )}
      {modal === "foxwq" && (
        <Modal title="野狐匯入" close={close}>
          <Foxwq r={r} close={close} />
        </Modal>
      )}
      {modal === "details" && s && (
        <Modal title="棋譜資訊" close={close}>
          <Details r={r} />
        </Modal>
      )}
      {modal === "void" && (
        <Modal title="雙方同意判定無勝負？" close={close}>
          <div className="flex justify-end gap-2">
            <button onClick={close}>取消</button>
            <button
              onClick={() => {
                act("void");
                close();
              }}
            >
              確認
            </button>
          </div>
        </Modal>
      )}
      {modal === "ai" && <AISettings close={close} />}
      {modal === "new" && <Setup close={close} />}
      {modal === "resign" && (
        <Modal title={turn + "棋確定認輸？"} close={close}>
          <div className="flex justify-end gap-2">
            <button onClick={close}>取消</button>
            <button
              className="danger"
              onClick={() => {
                act("resign");
                close();
              }}
            >
              確認認輸
            </button>
          </div>
        </Modal>
      )}
      {modal === "settings" && (
        <Modal title="棋盤設定" close={close} locked={installing}>
          {updates && (
            <SoftwareUpdate
              info={updates}
              lock={lockSettings}
              blocked={
                r.dirty ||
                r.busy ||
                review.busy ||
                live.status === "待計分" ||
                tally.busy
              }
            />
          )}
          <BackendSelect disabled={tally.busy || review.busy} />
          <p>
            套用至 AI 對弈、即時分析、復盤與死子判定。自訂引擎僅限個別功能。GPU
            啟動失敗時改用 CPU。
          </p>
          <label>
            滾輪向上為下一手
            <input
              type="checkbox"
              defaultChecked={localStorage.wheel === "reverse"}
              onChange={(e) =>
                (localStorage.wheel = e.target.checked ? "reverse" : "")
              }
            />
          </label>
          <label>
            讀秒提示音
            <input
              type="checkbox"
              defaultChecked={localStorage.countdown !== "off"}
              onChange={(e) =>
                (localStorage.countdown = e.target.checked ? "on" : "off")
              }
            />
          </label>
          {(["coords", "mark", "preview"] as const).map((key, i) => (
            <label key={key}>
              {["顯示座標", "最後一手標記", "落子預覽"][i]}
              <input
                type="checkbox"
                checked={view[key]}
                onChange={() => change({ ...view, [key]: !view[key] })}
              />
            </label>
          ))}
          <label>
            手數
            <select
              value={view.numbers}
              onChange={(e) => change({ ...view, numbers: +e.target.value })}
            >
              <option value="0">關閉</option>
              <option value="5">最近 5 手</option>
              <option value="10">最近 10 手</option>
              <option value="99999">全部</option>
            </select>
          </label>
          <details className="shortcuts">
            <summary>鍵盤快速鍵</summary>
            {["開啟棋譜", "儲存棋譜", "另存新檔", "研究模式前後手"].map(
              (name, i) => (
                <div key={name}>
                  {name}
                  <kbd>
                    {
                      [
                        shortcut("O"),
                        shortcut("S"),
                        shortcut("S", true),
                        "← / →",
                      ][i]
                    }
                  </kbd>
                </div>
              ),
            )}
          </details>
        </Modal>
      )}
    </div>
  );
}
const study = new URLSearchParams(window.location.search).get("study");
createRoot(document.getElementById("root")!).render(
  study ? <MatchStudy sgf={study} /> : <App />,
);
