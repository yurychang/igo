import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import type { Query, Settings } from "./src/ai.js";

export type Paths = { model?: string; executable?: string };
type Backend = "CPU" | "OpenCL" | "Metal" | "自訂";
// macOS 使用 Metal 引擎，無需像 OpenCL 先調校
export const gpuBackend = process.platform === "darwin" ? "Metal" : "OpenCL";
export function engineFile(root: string, type: "cpu" | "gpu") {
  return join(
    root,
    type === "cpu" ? "eigen" : gpuBackend.toLowerCase(),
    process.platform === "win32" ? "katago.exe" : "katago",
  );
}
type Pending = {
  resolve: (v: string) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

// One GTP request batch at a time. Match replies by command ID, never by arrival time.
class Client {
  private proc: ChildProcessWithoutNullStreams;
  private pending?: Pending;
  private seq = 0;
  private log = "";
  closed = false;
  initialized = false;
  ready: Promise<string>;
  constructor(
    exe: string,
    args: string[],
    cwd: string,
    readonly backend: Backend,
  ) {
    const proc = (this.proc = spawn(exe, args, {
      cwd,
      windowsHide: true,
      stdio: "pipe",
    }));
    proc.on("error", (e) => this.close(e.message));
    proc.stdin.on("error", (e) => this.close(e.message));
    proc.stderr.on(
      "data",
      (data) => (this.log = (this.log + data.toString()).slice(-600)),
    );
    proc.once("close", (code) =>
      this.close("引擎結束 (" + code + ") " + this.log),
    );
    createInterface({ input: proc.stdout }).on("line", (line) => {
      const response = /^([=?])(\d+)\s*(.*)$/.exec(line);
      if (!response || !this.pending) return;
      if (response[1] === "?") {
        this.close("GTP 指令失敗：" + response[3]);
        return;
      }
      if (Number(response[2]) !== this.seq) return;
      clearTimeout(this.pending.timer);
      this.pending.resolve(response[3].trim());
      this.pending = undefined;
    });
    this.ready = this.send(
      ["version"],
      backend === "OpenCL" ? 900000 : 60000,
    ).then((version) => {
      this.initialized = true;
      return version;
    });
  }
  close(reason = "已取消思考") {
    if (this.closed) return;
    this.closed = true;
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.reject(Error(reason));
      this.pending = undefined;
    }
    this.proc.kill();
  }
  send(commands: string[], timeout: number) {
    return new Promise<string>((resolve, reject) => {
      if (this.closed || this.pending) throw Error("引擎未就緒");
      const timer = setTimeout(
        () => this.close("引擎回應逾時 " + this.log),
        timeout,
      );
      this.pending = { resolve, reject, timer };
      this.proc.stdin.write(
        commands.map((c) => ++this.seq + " " + c + "\n").join(""),
      );
    });
  }
}

function commands(q: Query) {
  const point = /^[A-HJ-T][1-9][0-9]?$/;
  if (
    ![9, 13, 19].includes(q.size) ||
    !Number.isFinite(q.komi) ||
    !["B", "W"].includes(q.turn) ||
    q.initial.some((v) => !point.test(v)) ||
    q.moves.some((v) => !/^([BW]) (pass|[A-HJ-T][1-9][0-9]?)$/.test(v))
  )
    throw Error("棋局資料錯誤");
  return [
    "boardsize " + q.size,
    "clear_board",
    "kata-set-rules " + (q.rule === "日本" ? "japanese" : "chinese-ogs"),
    "komi " + q.komi,
    ...(q.initial.length ? ["set_free_handicap " + q.initial.join(" ")] : []),
    ...q.moves.map((m) => "play " + m),
    "genmove " + q.turn,
  ];
}
function argsFor(root: string, settings: Settings, paths: Paths) {
  const { visits, seconds, threads, rank } = settings;
  if (
    !Number.isInteger(visits) ||
    visits < 1 ||
    visits > 1000000 ||
    !Number.isFinite(seconds) ||
    seconds < 0.1 ||
    seconds > 600 ||
    !Number.isInteger(threads) ||
    threads < 1 ||
    threads > 64 ||
    typeof rank !== "string" ||
    (rank && !/^([1-9]d|([1-9]|1[0-9]|20)k)$/.test(rank))
  )
    throw Error("引擎參數錯誤");
  const model = paths.model || join(root, "model.bin.gz");
  if (!existsSync(model)) throw Error("找不到對弈模型：" + model);
  const args = ["gtp", "-config", join(root, "igo.cfg"), "-model", model];
  const overrides = [
    "maxVisits=" + visits,
    "maxTime=" + seconds,
    "numSearchThreads=" + threads,
  ];
  if (rank) {
    const human = join(root, "human.bin.gz");
    if (!existsSync(human)) throw Error("找不到人類棋風模型，請改用進階模式");
    args.push("-human-model", human);
    overrides.push(
      "humanSLProfile=rank_" + rank,
      "humanSLChosenMoveProp=1.0",
      "humanSLChosenMoveIgnorePass=true",
      "humanSLChosenMovePiklLambda=100000000",
      "chosenMoveTemperature=0.70",
      "chosenMoveTemperatureEarly=0.85",
    );
  }
  return [...args, "-override-config", overrides.join(",")];
}
export class KataGo {
  private clients = new Map<Backend, Client>();
  private key = "";
  private epoch = 0;
  private failed = "";
  private busy = false;
  constructor(
    private root: string,
    private cwd: string,
    private onGpu?: (state: "init" | "ready" | "failed") => void,
  ) {}
  stop() {
    this.epoch++;
    this.busy = false;
    for (const client of this.clients.values()) client.close();
    this.clients.clear();
    this.failed = "";
  }
  cancel() {
    if (this.busy) this.stop();
  }
  private prepare(settings: Settings, paths: Paths) {
    const args = argsFor(this.root, settings, paths);
    // 自動與 GPU 共用同一個 GPU 程序，只有等待策略不同。
    const key = JSON.stringify([
      args,
      settings.backend === "gpu" ? "auto" : settings.backend,
      paths.executable,
    ]);
    if (this.busy || key !== this.key) this.stop();
    this.key = key;
    const epoch = this.epoch;
    const check = () => {
      if (this.epoch !== epoch) throw Error("已取消思考");
    };
    const get = (backend: Backend) => {
      check();
      let client = this.clients.get(backend);
      if (!client || client.closed) {
        const exe =
          backend === "自訂"
            ? paths.executable
            : engineFile(this.root, backend === "CPU" ? "cpu" : "gpu");
        if (!exe || !existsSync(exe))
          throw Error("找不到 " + backend + " 引擎，請檢查設定");
        client = new Client(exe, args, this.cwd, backend);
        this.clients.set(backend, client);
        if (backend === gpuBackend) {
          this.onGpu?.("init");
          const current = client;
          current.ready.then(
            () => {
              if (!current.closed && this.epoch === epoch)
                this.onGpu?.("ready");
            },
            (error) => {
              if (this.epoch !== epoch) return;
              this.failed = error.message;
              this.onGpu?.("failed");
            },
          );
        }
      }
      return client;
    };
    return { epoch, check, get };
  }
  warm(settings: Settings, paths: Paths = {}) {
    if (settings.backend !== "auto" && settings.backend !== "gpu") return;
    try {
      const { get } = this.prepare(settings, paths);
      this.failed = "";
      get(gpuBackend);
    } catch (error) {
      this.failed = (error as Error).message;
      this.onGpu?.("failed");
    }
  }
  async generate(q: Query, settings: Settings, paths: Paths = {}) {
    const batch = commands(q);
    const { epoch, check, get } = this.prepare(settings, paths);
    this.busy = true;
    const run = async (client: Client, note = "") => {
      const version = await client.ready;
      check();
      const move = await client.send(batch, settings.seconds * 1000 + 30000);
      check();
      return {
        move,
        backend: client.backend,
        note,
        version,
        model: basename(paths.model || "model.bin.gz"),
      };
    };
    try {
      if (settings.backend === "custom") return await run(get("自訂"));
      if (settings.backend !== "cpu" && !this.failed) {
        try {
          const gpu = get(gpuBackend);
          if (settings.backend === "gpu" || gpu.initialized) {
            const result = await run(gpu);
            this.clients.get("CPU")?.close();
            this.clients.delete("CPU");
            return result;
          }
        } catch (e) {
          check();
          this.failed = (e as Error).message;
        }
      }
      return await run(
        get("CPU"),
        settings.backend !== "cpu"
          ? this.failed
            ? "GPU 無法使用：" + this.failed
            : "GPU 初始化中，暫用 CPU"
          : "",
      );
    } finally {
      if (this.epoch === epoch) this.busy = false;
    }
  }
}
