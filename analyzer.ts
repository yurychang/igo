import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import type { Paths } from "./engine.js";
import type { AnalysisQuery, Packet } from "./src/analysis.js";
export type Job = {
  id: string;
  query: AnalysisQuery;
  limit: number;
  backend: "cpu" | "gpu" | "auto" | "custom";
  samples: number[];
};
export type Update = {
  id: string;
  sample?: number;
  data?: Packet;
  error?: string;
  status?: string;
};
type Sink = (event: Update) => void;
type Worker = {
  child: ChildProcessWithoutNullStreams;
  ready: boolean;
  label: string;
};
export type GpuNotice = "init" | "ready" | "failed";
export class Analyzer {
  private workers = new Map<string, Worker>();
  private active?: { job: Job; send: Sink; worker?: Worker };
  private timer?: ReturnType<typeof setTimeout>;
  private timeout?: ReturnType<typeof setTimeout>;
  private gpuError = "";
  constructor(
    private root: string,
    private cwd: string,
    private gpuGraceMs = 2500,
    private onGpu?: (state: GpuNotice) => void,
  ) {}
  private write(w: Worker, value: object) {
    w.child.stdin.write(JSON.stringify(value) + "\n");
  }
  cancel(id?: string) {
    if (!this.active || (id && this.active.job.id !== id)) return;
    clearTimeout(this.timer);
    clearTimeout(this.timeout);
    const { worker, job } = this.active;
    this.active = undefined;
    if (worker)
      for (const terminateId of [job.id, job.id + "-curve"])
        this.write(worker, { id: "cancel", action: "terminate", terminateId });
  }
  close() {
    this.cancel();
    for (const w of this.workers.values()) w.child.kill();
    this.workers.clear();
    this.gpuError = "";
  }
  private receive(w: Worker, line: string) {
    if (this.workers.get(w.label) !== w) return;
    let packet;
    try {
      packet = JSON.parse(line);
    } catch {
      return;
    }
    if (packet.id === "ready") {
      if (!w.ready && w.label === "gpu") this.onGpu?.("ready");
      w.ready = true;
      return;
    }
    const a = this.active;
    if (!a || a.worker !== w) return;
    const id = a.job.id;
    const sample = packet.id === id + "-curve";
    if (!sample && packet.id !== id) return;
    if (packet.error) {
      if (!sample) {
        a.send({ id, error: packet.error });
        this.cancel(id);
      }
      return;
    }
    if (!packet.rootInfo) return;
    if (!w.ready && w.label === "gpu") this.onGpu?.("ready");
    w.ready = true;
    if (!sample) {
      clearTimeout(this.timeout);
      if (packet.isDuringSearch) this.watch(w);
    }
    a.send({
      id,
      data: packet,
      sample: sample ? packet.turnNumber : undefined,
    });
  }
  private watch(w: Worker) {
    clearTimeout(this.timeout);
    this.timeout = setTimeout(
      () => this.fail(w, "分析引擎回應逾時"),
      w.label === "gpu" && !w.ready ? 900000 : 90000,
    );
  }
  private fail(w: Worker, error: string) {
    if (this.workers.get(w.label) !== w) return;
    this.workers.delete(w.label);
    w.child.kill();
    if (w.label === "gpu") {
      this.gpuError = error;
      this.onGpu?.("failed");
    }
    const a = this.active;
    if (!a || a.worker !== w) return;
    clearTimeout(this.timeout);
    clearTimeout(this.timer);
    if (w.label === "gpu") {
      this.submit("cpu");
    } else {
      a.send({ id: a.job.id, error });
      this.active = undefined;
    }
  }
  private paths: Paths = {};
  private backend?: Job["backend"];
  private launch(label: string) {
    const exe =
      label === "custom"
        ? this.paths.executable
        : join(this.root, label === "gpu" ? "opencl" : "eigen", "katago.exe");
    if (!exe) throw Error("尚未指定自訂引擎");
    const child = spawn(
      exe,
      [
        "analysis",
        "-config",
        join(this.root, "analysis.cfg"),
        "-model",
        this.paths.model || join(this.root, "model.bin.gz"),
      ],
      { cwd: this.cwd, windowsHide: true, stdio: "pipe" },
    );
    const w = { child, ready: false, label };
    this.workers.set(label, w);
    if (label === "gpu") this.onGpu?.("init");
    let log = "";
    child.on("error", (e) => this.fail(w, e.message));
    child.stdin.on("error", (e) => this.fail(w, e.message));
    child.stderr.on("data", (d) => (log = (log + d.toString()).slice(-450)));
    child.on("close", (code) =>
      this.fail(w, "分析引擎結束 (" + code + ") " + log),
    );
    createInterface({ input: child.stdout }).on("line", (line) =>
      this.receive(w, line),
    );
    this.write(w, { id: "ready", action: "query_version" });
    return w;
  }
  private submit(label: string) {
    const a = this.active;
    if (!a) return;
    const { job, send } = a;
    const { id, query: q, samples, limit } = job;
    let w: Worker;
    try {
      w = this.workers.get(label) ?? this.launch(label);
    } catch (e) {
      if (label === "gpu") {
        this.gpuError = (e as Error).message;
        this.submit("cpu");
        return;
      }
      send({ id, error: (e as Error).message });
      this.cancel();
      return;
    }
    a.worker = w;
    const status =
      label === "gpu"
        ? "OpenCL"
        : label === "custom"
          ? "自訂"
          : job.backend !== "cpu"
            ? this.gpuError
              ? "CPU · GPU 不可用"
              : "CPU · GPU 初始化中"
            : "CPU";
    if (label === "gpu" && w.ready) {
      this.workers.get("cpu")?.child.kill();
      this.workers.delete("cpu");
    }
    send({ id, status });
    this.watch(w);
    if (!w.ready && job.backend === "auto" && label === "gpu") {
      this.timer = setTimeout(() => {
        if (this.active !== a || w.ready) return;
        this.write(w, { id: "cancel", action: "terminate_all" });
        this.submit("cpu");
      }, this.gpuGraceMs);
    }
    const base = {
      boardXSize: q.boardXSize,
      boardYSize: q.boardYSize,
      komi: q.komi,
      rules: q.rules,
      initialStones: q.initialStones,
      initialPlayer: q.initialPlayer,
      moves: q.moves,
    };
    this.write(w, {
      ...base,
      id,
      maxVisits: limit || 1000000000,
      includeOwnership: true,
      reportDuringSearchEvery: 0.35,
    });
    if (samples.length)
      this.write(w, {
        ...base,
        id: id + "-curve",
        analyzeTurns: samples,
        maxVisits: 12,
        priority: -1,
      });
  }
  start(job: Job, paths: Paths, send: Sink) {
    this.cancel();
    if (
      !Number.isInteger(job.limit) ||
      job.limit < 0 ||
      job.limit > 1000000 ||
      job.samples.length > 16 ||
      !["cpu", "gpu", "auto", "custom"].includes(job.backend)
    )
      throw Error("分析參數錯誤");
    if (
      this.backend !== job.backend ||
      paths.model !== this.paths.model ||
      paths.executable !== this.paths.executable
    )
      this.close();
    this.backend = job.backend;
    this.paths = paths;
    this.active = { job, send };
    if (job.backend === "cpu" || job.backend === "custom")
      return this.submit(job.backend);
    const warming =
      job.backend === "auto" &&
      this.workers.get("gpu")?.ready === false &&
      this.workers.has("cpu");
    this.submit(this.gpuError || warming ? "cpu" : "gpu");
  }
}
