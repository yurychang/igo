import {
  app,
  BrowserWindow,
  Menu,
  nativeImage,
  type BrowserWindowConstructorOptions,
} from "electron";
import { fileURLToPath } from "node:url";
const mac = process.platform === "darwin";
function page() {
  return fileURLToPath(new URL("../dist/index.html", import.meta.url));
}
function createWindow(options: BrowserWindowConstructorOptions) {
  const icon = nativeImage.createFromPath(
    fileURLToPath(new URL("../build/icon.png", import.meta.url)),
  );
  const window = new BrowserWindow({
    icon: icon.isEmpty() ? undefined : icon,
    backgroundColor: "#151c1b",
    webPreferences: {
      preload: fileURLToPath(new URL("../preload.cjs", import.meta.url)),
      backgroundThrottling: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
    ...options,
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (e) => e.preventDefault());
  return window;
}
function openWindow() {
  const window = createWindow({
    title: "iGo 圍棋",
    width: 1240,
    height: 870,
    minWidth: 920,
    minHeight: 680,
    // macOS 保留系統的紅黃綠按鈕，其他平台由介面自繪
    ...(mac
      ? { titleBarStyle: "hidden", trafficLightPosition: { x: 12, y: 12 } }
      : { frame: false }),
  });
  const winIpc = window.webContents.ipc;
  winIpc.on("window:minimize", () => window.minimize());
  winIpc.on("window:maximize", () => {
    if (window.isMaximized()) window.unmaximize();
    else window.maximize();
  });
  winIpc.on("window:close", () => window.close());
  winIpc.handle("window:maximized", () => window.isMaximized());
  const pushMax = () => {
    if (!window.isDestroyed() && !window.webContents.isDestroyed())
      window.webContents.send("window:state", window.isMaximized());
  };
  window.on("maximize", pushMax);
  window.on("unmaximize", pushMax);
  window.webContents.on("will-prevent-unload", (event) => {
    if (
      dialog.showMessageBoxSync(window, {
        type: "warning",
        message: "棋譜尚未儲存，確定離開？",
        buttons: ["取消", "放棄變更"],
        cancelId: 0,
      }) === 1
    )
      event.preventDefault();
  });
  connectEngine(window);
  connectUpdates(window);
  winIpc.handle("foxwq:list", (_, name) => listGames(fetch, name));
  winIpc.handle("foxwq:get", (_, id) => fetchGame(fetch, id));
  void window.loadFile(page());
}
// macOS 的剪貼簿、結束與視窗快速鍵都由應用程式選單提供
function macMenu() {
  return Menu.buildFromTemplate([
    {
      label: "iGo 圍棋",
      submenu: [
        { role: "about", label: "關於 iGo 圍棋" },
        { type: "separator" },
        { role: "hide", label: "隱藏 iGo 圍棋" },
        { role: "hideOthers", label: "隱藏其他" },
        { role: "unhide", label: "全部顯示" },
        { type: "separator" },
        { role: "quit", label: "結束 iGo 圍棋" },
      ],
    },
    {
      label: "編輯",
      submenu: [
        { role: "undo", label: "還原" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪下" },
        { role: "copy", label: "拷貝" },
        { role: "paste", label: "貼上" },
        { role: "selectAll", label: "全選" },
      ],
    },
    {
      label: "視窗",
      role: "window",
      submenu: [
        { role: "minimize", label: "縮到最小" },
        { role: "zoom", label: "縮放" },
        { role: "togglefullscreen", label: "切換全螢幕" },
        { type: "separator" },
        { role: "close", label: "關閉視窗" },
      ],
    },
  ]);
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(mac ? macMenu() : null);
  if (process.platform === "win32")
    app.setAppUserModelId(
      app.isPackaged ? "org.igo.desktop" : "org.igo.desktop.dev",
    );
  openWindow();
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) openWindow();
  });
});
app.on("window-all-closed", () => {
  if (!mac) app.quit();
});
import { dialog, ipcMain } from "electron";
import { readFile, writeFile, stat, rename, unlink } from "node:fs/promises";
import { basename, extname } from "node:path";
import { randomUUID } from "node:crypto";
const filters = [{ name: "SGF 圍棋棋譜", extensions: ["sgf"] }];
const files = new Map<string, { path: string; owner: number; mtime: number }>();
async function remember(path: string, owner: number) {
  const id = randomUUID();
  files.set(id, { path, owner, mtime: (await stat(path)).mtimeMs });
  return { id, name: basename(path) };
}
const maxSize = 4 * 1024 * 1024;
ipcMain.handle("sgf:open", async ({ sender }) => {
  const win = BrowserWindow.fromWebContents(sender)!;
  const result = await dialog.showOpenDialog(win, {
    filters,
    properties: ["openFile"],
  });
  if (result.canceled) return;
  const path = result.filePaths[0];
  if (extname(path).toLowerCase() !== ".sgf") throw Error("請選擇 SGF 檔案");
  if ((await stat(path)).size > maxSize) throw Error("棋譜超過 4 MB");
  const bytes = await readFile(path);
  const charset =
    bytes
      .subarray(0, 4096)
      .toString("latin1")
      .match(/CA\[([\w.-]+)\]/i)?.[1] ?? "utf-8";
  const text = new TextDecoder(charset, { fatal: true }).decode(bytes);
  return { ...(await remember(path, sender.id)), text };
});
ipcMain.handle("sgf:save", async ({ sender }, text: string, id?: string) => {
  if (typeof text !== "string" || Buffer.byteLength(text) > maxSize)
    throw Error("棋譜超過 4 MB");
  const existing = id && files.get(id);
  let path: string;
  if (existing && existing.owner === sender.id) {
    path = existing.path;
    if ((await stat(path)).mtimeMs !== existing.mtime)
      throw Error("原檔已變更，請另存新檔");
  } else {
    const result = await dialog.showSaveDialog(
      BrowserWindow.fromWebContents(sender)!,
      { filters, defaultPath: "iGo.sgf" },
    );
    if (result.canceled || !result.filePath) return;
    path = result.filePath;
    if (extname(path).toLowerCase() !== ".sgf")
      throw Error("請使用 .sgf 副檔名");
  }
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, text, { flag: "wx" });
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
  if (id) files.delete(id);
  return remember(path, sender.id);
});
import { KataGo, type Paths } from "./engine.js";
import { join } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import { Analyzer } from "./analyzer.js";
function engineRoot() {
  return join(
    app.getAppPath().endsWith(".asar")
      ? process.resourcesPath
      : app.getAppPath(),
    "engines",
  );
}
function connectEngine(win: BrowserWindow) {
  const sender = win.webContents;
  const cwd = join(app.getPath("userData"), "katago");
  mkdirSync(cwd, { recursive: true });
  const preferences = join(cwd, "paths.json");
  let paths: Paths = {};
  try {
    paths = JSON.parse(readFileSync(preferences, "utf8"));
  } catch {
    /* First launch */
  }
  let gpuState: "init" | "ready" | "failed" | "" = "";
  const notifyGpu = (state: "init" | "ready" | "failed") => {
    if (state === gpuState) return;
    gpuState = state;
    if (!sender.isDestroyed()) sender.send("gpu:status", state);
  };
  const engine = new KataGo(engineRoot(), cwd, notifyGpu);
  const analyzer = new Analyzer(engineRoot(), cwd, 2500, notifyGpu);
  const cancelArchive = connectArchive(win, () => paths, analyzer);
  sender.ipc.handle("analysis:start", (_, job) => {
    cancelArchive();
    return analyzer.start(job, paths, (update) => {
      if (!sender.isDestroyed()) sender.send("analysis:update", update);
    });
  });
  sender.ipc.on("analysis:warm", (_, backend) => {
    if (backend === "auto" || backend === "cpu" || backend === "gpu")
      analyzer.warm(backend, paths);
  });
  sender.ipc.on("analysis:cancel", (_, id) => analyzer.cancel(id));
  sender.ipc.on("analysis:close", () => {
    cancelArchive();
    analyzer.close();
  });
  sender.on("render-process-gone", () => {
    cancelArchive();
    analyzer.close();
  });
  win.on("closed", () => {
    cancelArchive();
    analyzer.close();
  });
  sender.ipc.on("ai:warm", (_, settings) => {
    if (settings?.backend === "auto" || settings?.backend === "gpu")
      engine.warm(settings, paths);
  });
  sender.ipc.handle("ai:generate", (_, query, settings) =>
    engine.generate(query, settings, paths),
  );
  sender.ipc.on("ai:stop", () => engine.stop());
  sender.ipc.on("ai:cancel", () => engine.cancel());
  sender.ipc.handle("ai:paths", () => paths);
  sender.ipc.handle(
    "ai:choose",
    async (_, key: "executable" | "model", reset: boolean) => {
      if (key !== "model" && key !== "executable") throw Error("未知路徑");
      const next = { ...paths };
      if (reset) delete next[key];
      else {
        const model = key === "model";
        const pick = await dialog.showOpenDialog(win, {
          title: model
            ? "選擇 KataGo 神經網路模型"
            : "請僅選擇信任的 KataGo 執行檔",
          properties: ["openFile"],
          filters: [
            {
              name: model ? "KataGo 模型" : "KataGo",
              extensions: model
                ? ["gz", "bin", "txt"]
                : process.platform === "win32"
                  ? ["exe"]
                  : ["*"],
            },
          ],
        });
        if (pick.canceled) return paths;
        next[key] = pick.filePaths[0];
      }
      await writeFile(preferences, JSON.stringify(next));
      engine.stop();
      cancelArchive();
      analyzer.close();
      paths = next;
      return paths;
    },
  );
  sender.on("render-process-gone", () => engine.stop());
  win.on("closed", () => engine.stop());
}
import { Archive } from "./archive.js";
import { statSync } from "node:fs";
import type { AnalysisQuery } from "./src/analysis.js";
type EvalOptions = { maxTime?: number; minCacheVisits?: number };
function connectArchive(
  win: BrowserWindow,
  getPaths: () => Paths,
  worker: Analyzer,
) {
  const ipc = win.webContents.ipc;
  const db = new Archive(join(app.getPath("userData"), "igo.sqlite"));
  ipc.handle("library:save", (_, row) => db.save(row));
  ipc.handle("library:list", (_, name, date, result, sources) =>
    db.list(name, date, result, sources),
  );
  ipc.handle("review:get", (_, line) => db.review(line));
  ipc.handle("review:save", (_, line, data) => db.saveReview(line, data));
  ipc.handle("library:find", (_, sgf) => db.find(sgf));
  ipc.handle("library:get", (_, id) => db.get(id));
  const cancel = serveEvaluate(win, db, getPaths, worker);
  const closeStudy = connectStudy(win, db, getPaths);
  win.on("closed", () => {
    closeStudy();
    cancel();
    db.close();
  });
  win.webContents.on("render-process-gone", () => {
    cancel();
  });
  return cancel;
}
function serveEvaluate(
  win: BrowserWindow,
  db: Archive,
  getPaths: () => Paths,
  worker: Analyzer,
) {
  const ipc = win.webContents.ipc;
  const root = engineRoot();
  let owner: string | undefined;
  let running:
    { id: string; request: string; reject: (e: Error) => void } | undefined;
  function cancel(id?: string) {
    if (id && owner !== id) return;
    owner = undefined;
    if (running) {
      worker.cancel(running.request);
      running.reject(Error("已停止"));
      running = undefined;
    }
  }
  ipc.on("library:cancel", (_, id) => cancel(id));
  ipc.handle(
    "library:evaluate",
    (
      _,
      id: string,
      query: AnalysisQuery,
      visits: number,
      backend: "auto" | "gpu" | "cpu",
      options?: EvalOptions,
    ) => {
      const maxTime = options?.maxTime;
      const minCacheVisits = options?.minCacheVisits;
      if (
        !["auto", "gpu", "cpu"].includes(backend) ||
        !Number.isInteger(visits) ||
        visits < 1 ||
        visits > 3000 ||
        (maxTime !== undefined &&
          (!Number.isFinite(maxTime) || maxTime < 0.1 || maxTime > 60)) ||
        (minCacheVisits !== undefined &&
          (!Number.isInteger(minCacheVisits) ||
            minCacheVisits < 1 ||
            minCacheVisits > visits))
      )
        throw Error("復盤參數錯誤");
      if (owner !== id || running) cancel();
      owner = id;
      const paths = getPaths();
      const model = paths.model || join(root, "model.bin.gz");
      const key = JSON.stringify([
        1,
        paths.model ?? "default",
        statSync(model).mtimeMs,
        query,
      ]);
      const cached = db.lookup(key, minCacheVisits ?? visits);
      if (cached) return { packet: JSON.parse(cached), cached: true };
      return new Promise((resolve, reject) => {
        const request = randomUUID();
        running = { id, request, reject };
        let status = "";
        worker.start(
          {
            id: request,
            query,
            limit: visits,
            backend,
            samples: [],
            maxTime,
            stream: false,
            gpuGraceMs: maxTime !== undefined ? 1500 : 2500,
          },
          paths,
          (event) => {
            if (running?.request !== request) return;
            if (event.status) {
              status = event.status;
              win.webContents.send("library:status", { id, status });
            }
            if (event.error) {
              running = undefined;
              reject(Error(event.error));
              return;
            }
            if (!event.data || event.data.isDuringSearch) return;
            running = undefined;
            try {
              const packet = event.data;
              packet.moveInfos = packet.moveInfos
                .sort((a, b) => a.order - b.order)
                .slice(0, 8);
              const actual = Math.max(
                1,
                Math.round(packet.rootInfo.visits || 0),
              );
              const storedVisits =
                maxTime !== undefined ? actual : Math.max(visits, actual);
              db.putEval(key, storedVisits, JSON.stringify(packet));
              resolve({ packet, cached: false, status });
            } catch (e) {
              reject(e);
            }
          },
        );
      });
    },
  );
  return cancel;
}
// 對局研究視窗自備分析引擎，避免打斷主視窗的對弈、分析與復盤
function connectStudy(main: BrowserWindow, db: Archive, getPaths: () => Paths) {
  let study: BrowserWindow | undefined;
  let shown = "";
  main.webContents.ipc.on("study:open", (_, sgf: unknown) => {
    if (typeof sgf !== "string" || Buffer.byteLength(sgf) > maxSize) return;
    if (!study) {
      const win = createWindow({
        title: "iGo 對局研究",
        width: 720,
        height: 780,
        minWidth: 520,
        minHeight: 600,
      });
      const worker = new Analyzer(
        engineRoot(),
        join(app.getPath("userData"), "katago"),
      );
      const cancel = serveEvaluate(win, db, getPaths, worker);
      const stop = () => {
        cancel();
        worker.close();
      };
      win.webContents.on("render-process-gone", stop);
      win.on("closed", () => {
        stop();
        study = undefined;
        shown = "";
      });
      study = win;
    }
    // 局面沒變就保留視窗內的試下
    if (shown !== sgf) {
      shown = sgf;
      void study.loadFile(page(), { query: { study: sgf } });
    }
    if (study.isMinimized()) study.restore();
    study.focus();
  });
  return () => study?.destroy();
}

import { fetchGame, listGames } from "./foxwq.js";
import { Updates, github } from "./updates.js";
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
function connectUpdates(win: BrowserWindow) {
  const web = win.webContents;
  const ipc = web.ipc;
  const dir = join(app.getPath("userData"), "updates");
  const disabled = join(dir, "disabled");
  const installed = existsSync(
    join(dirname(process.execPath), "Uninstall iGo.exe"),
  );
  const supported = process.platform === "win32" && process.arch === "x64";
  const snapshot = () => ({
    ...updates.state,
    current: updates.current,
    auto: !existsSync(disabled),
    installed,
    supported,
  });
  function publish() {
    if (!web.isDestroyed()) web.send("updates:state", snapshot());
  }
  const updates = new Updates(app.getVersion(), dir, github, publish);
  void updates.clean();
  ipc.handle("updates:get", snapshot);
  ipc.handle("updates:enable", async (_, flag: boolean) => {
    if (typeof flag !== "boolean") throw Error("偏好設定錯誤");
    if (flag)
      await unlink(disabled).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    else {
      mkdirSync(dir, { recursive: true });
      writeFileSync(disabled, "");
      updates.cancel();
    }
    publish();
    if (flag) autoCheck();
  });
  ipc.on("updates:check", () => {
    if (supported) void updates.check();
  });
  ipc.on("updates:cancel", () => updates.cancel());
  function autoCheck() {
    if (
      supported &&
      app.isPackaged &&
      !existsSync(disabled) &&
      updates.state.phase !== "ready"
    )
      void updates.check();
  }
  const first = setTimeout(autoCheck, 15000);
  const periodic = setInterval(autoCheck, 6 * 60 * 60 * 1000);
  win.once("closed", () => {
    clearTimeout(first);
    clearInterval(periodic);
    updates.cancel();
  });
  let confirming = false;
  ipc.handle("updates:install", async () => {
    if (confirming || !supported || updates.state.phase !== "ready") return;
    confirming = true;
    try {
      const file = await updates.installer();
      if (win.isDestroyed()) return;
      const child = spawn(
        file,
        installed ? ["/S", "--updated", "--force-run"] : [],
        { detached: true, stdio: "ignore", windowsHide: false },
      );
      await new Promise<void>((resolve, reject) => {
        child.once("error", reject);
        child.once("spawn", resolve);
      });
      child.unref();
      app.quit();
    } catch {
      updates.restore();
      throw Error("無法啟動安裝，請重新檢查更新。");
    } finally {
      confirming = false;
    }
  });
}
