type Asset = {
  id: number;
  state: string;
  name: string;
  size: number;
  digest: string;
};
type Release = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: Asset[];
};
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export function selectRelease(current: string, release: Release) {
  if (
    release.draft !== false ||
    release.prerelease !== false ||
    !release.tag_name.startsWith("v")
  )
    return;
  const version = release.tag_name.slice(1);
  if (!versionPattern.test(version) || !versionPattern.test(current)) return;
  const parts = current.split(".").map(Number);
  const delta = version
    .split(".")
    .map((v, i) => Number(v) - parts[i])
    .find((n) => n !== 0);
  if (!delta || delta < 0) return;
  const name = "iGo-Setup-" + version + "-x64.exe";
  const a = release.assets.find((a) => a.name === name);
  if (
    !a ||
    a.state !== "uploaded" ||
    !Number.isSafeInteger(a.id) ||
    a.id < 1 ||
    !Number.isSafeInteger(a.size) ||
    a.size < 1 ||
    a.size > 1024 ** 3 ||
    !/^sha256:[a-f0-9]{64}$/.test(a.digest)
  )
    throw Error("新版缺少可驗證的 Windows x64 安裝檔");
  return { version, name, id: a.id, size: a.size, hash: a.digest.slice(7) };
}
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, unlink, lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
type Target = NonNullable<ReturnType<typeof selectRelease>>;
type Source = {
  latest(signal: AbortSignal): Promise<Release | null>;
  download(id: number, signal: AbortSignal): AsyncIterable<Buffer>;
};
export type UpdateState = {
  phase:
    | "idle"
    | "checking"
    | "current"
    | "empty"
    | "downloading"
    | "ready"
    | "verifying"
    | "error";
  version?: string;
  percent?: number;
  message?: string;
};
async function valid(file: string, t: Target) {
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.size !== t.size) return false;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest("hex") === t.hash;
  } catch {
    return false;
  }
}
export class Updates {
  state: UpdateState = { phase: "idle" };
  private active?: AbortController;
  private target?: Target;
  constructor(
    readonly current: string,
    private dir: string,
    private source: Source,
    private notify: (s: UpdateState) => void,
  ) {}
  private set(state: UpdateState) {
    this.state = state;
    this.notify(state);
  }
  cancel() {
    this.active?.abort();
  }
  async check() {
    if (this.active || this.state.phase === "verifying") return;
    const controller = (this.active = new AbortController());
    const { signal } = controller;
    this.target = undefined;
    this.set({ phase: "checking" });
    let partial: string | undefined;
    try {
      const release = await this.source.latest(signal);
      signal.throwIfAborted();
      if (!release) return this.set({ phase: "empty" });
      const t = selectRelease(this.current, release);
      if (!t) return this.set({ phase: "current" });
      const file = join(this.dir, t.name);
      await mkdir(this.dir, { recursive: true });
      if (!(await valid(file, t))) {
        partial = file + "." + randomUUID() + ".part";
        const stream = this.source.download(t.id, signal);
        let total = 0;
        const progress = (percent: number) =>
          this.set({ phase: "downloading", version: t.version, percent });
        progress(0);
        const report = (n: number) => {
          if (n !== this.state.percent) progress(n);
        };
        await pipeline(
          async function* () {
            for await (const chunk of stream) {
              total += chunk.length;
              if (total > t.size) throw Error("更新檔大小不符");
              report(Math.floor((total * 100) / t.size));
              yield chunk;
            }
          },
          createWriteStream(partial, { flags: "wx" }),
          { signal },
        );
        if (!(await valid(partial, t)))
          throw Error("更新檔驗證失敗，請重新檢查");
        signal.throwIfAborted();
        await rename(partial, file);
        partial = undefined;
      }
      signal.throwIfAborted();
      this.target = t;
      this.set({ phase: "ready", version: t.version });
    } catch (e) {
      this.set(
        signal.aborted
          ? { phase: "idle" }
          : { phase: "error", message: (e as Error).message },
      );
    } finally {
      if (partial) await unlink(partial).catch(() => {});
      this.active = undefined;
    }
  }
  async installer() {
    const t = this.target;
    if (!t || this.state.phase !== "ready") throw Error("更新尚未就緒");
    this.set({ phase: "verifying", version: t.version });
    const path = join(this.dir, t.name);
    if (!(await valid(path, t))) {
      this.target = undefined;
      this.set({ phase: "error", message: "安裝檔已變更，請重新檢查" });
      throw Error("驗證失敗");
    }
    return path;
  }
  restore() {
    if (this.target) this.set({ phase: "ready", version: this.target.version });
  }
  async clean() {
    // Only remove our own installers after an upgrade and abandoned partial files.
    const names = await readdir(this.dir).catch(() => []);
    for (const name of names) {
      const m = /^iGo-Setup-([0-9.]+)-x64\.exe(\.[a-f0-9-]{36}\.part)?$/.exec(
        name,
      );
      if (!m) continue;
      const file = join(this.dir, name);
      if (m[2]) {
        const stat = await lstat(file).catch(() => undefined);
        if (!stat || Date.now() - stat.mtimeMs < 86400000) continue;
      } else if (m[1] !== this.current) continue;
      await unlink(file).catch(() => {});
    }
  }
}

const releases = "https://api.github.com/repos/yurychang/igo/releases";
const accessError = "無法存取公開更新，請確認網路後重試。";

async function request(url: string, signal: AbortSignal, binary = false) {
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    redirect: "manual",
    headers: {
      "User-Agent": "iGo-desktop",
      Accept: binary
        ? "application/octet-stream"
        : "application/vnd.github+json",
    },
  }).catch(() => {
    throw Error(accessError);
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    if (
      response.status === 429 ||
      (response.headers.get("x-ratelimit-remaining") === "0" &&
        response.status === 403)
    )
      throw Error("GitHub 查詢次數已達上限，請稍後再試。");
  }
  return response;
}

export const github: Source = {
  async latest(cancel) {
    const signal = AbortSignal.any([cancel, AbortSignal.timeout(30000)]);
    const r = await request(releases + "/latest", signal);
    if (r.status === 404) {
      // A missing or inaccessible repository also returns 404.
      const list = await request(releases + "?per_page=1", signal);
      if (list.ok && Array.isArray(await list.json())) return null;
    }
    if (r.status !== 200) throw Error(accessError);
    return (await r.json()) as Release;
  },
  async *download(id, cancel) {
    const signal = AbortSignal.any([
      cancel,
      AbortSignal.timeout(30 * 60 * 1000),
    ]);
    let r = await request(releases + "/assets/" + id, signal, true);
    if (r.status === 302) {
      const url = new URL(r.headers.get("location") ?? "");
      if (
        url.origin !== "https://release-assets.githubusercontent.com" ||
        url.username ||
        url.password
      )
        throw Error("更新檔來源不符");
      r = await request(url.href, signal, true);
    }
    if (r.status !== 200 || !r.body) throw Error(accessError);
    const reader = r.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        yield Buffer.from(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  },
};
