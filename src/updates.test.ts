import { test, expect } from "vitest";
import { selectRelease } from "../updates";
const release = {
  tag_name: "v0.10.0",
  draft: false,
  prerelease: false,
  assets: [
    {
      id: 45,
      state: "uploaded",
      name: "iGo-Setup-0.10.0-x64.exe",
      size: 3,
      digest:
        "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    },
  ],
};
test("更新只接受較新的正式版與對應的 x64 安裝檔", () => {
  expect(selectRelease("0.9.0", release)?.version).toBe("0.10.0");
  for (const current of ["0.10.0", "1.0.0"])
    expect(selectRelease(current, release)).toBeUndefined();
  for (const field of [
    { draft: true },
    { prerelease: true },
    { tag_name: "v0.10.0-beta.2" },
  ])
    expect(selectRelease("0.9.0", { ...release, ...field })).toBeUndefined();
  for (const field of [
    { name: "other.exe" },
    { digest: null },
    { id: "../assets" },
    { size: -1 },
  ])
    expect(() =>
      selectRelease("0.9.0", {
        ...release,
        assets: [
          JSON.parse(JSON.stringify({ ...release.assets[0], ...field })),
        ],
      }),
    ).toThrow();
});
import { Updates } from "../updates";
import { mkdtemp, writeFile, rm, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
test("更新檔驗證、損壞清除、重試與安裝前再驗證", async () => {
  const dir = await mkdtemp(join(tmpdir(), "igo-check-"));
  let bytes = "bad",
    downloads = 0;
  try {
    const u = new Updates(
      "0.9.0",
      dir,
      {
        latest: async () => release,
        async *download() {
          downloads++;
          yield Buffer.from(bytes);
        },
      },
      () => {},
    );
    await u.check();
    expect(u.state.phase).toBe("error");
    expect(await readdir(dir)).toEqual([]);
    bytes = "abc";
    await u.check();
    expect(u.state.phase).toBe("ready");
    await u.check();
    expect(downloads).toBe(2);
    const path = await u.installer();
    u.restore();
    await writeFile(path, "bad");
    await expect(u.installer()).rejects.toThrow();
    expect(u.state.phase).toBe("error");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("沒有正式版、無權存取與取消更新分開顯示，重複檢查共用進行中工作", async () => {
  let calls = 0;
  const u = new Updates(
    "0.9.0",
    tmpdir(),
    {
      async latest(signal) {
        calls++;
        if (calls === 1) return null;
        if (calls === 2) throw Error("無法存取");
        return new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(Error("cancel"))),
        );
      },
      async *download() {
        throw Error("unexpected");
      },
    },
    () => {},
  );
  await u.check();
  expect(u.state.phase).toBe("empty");
  await u.check();
  expect(u.state.phase).toBe("error");
  const pending = u.check();
  await u.check();
  u.cancel();
  await pending;
  expect(calls).toBe(3);
  expect(u.state.phase).toBe("idle");
});
test("下載中取消會移除暫存檔，無法啟動安裝", async () => {
  const dir = await mkdtemp(join(tmpdir(), "igo-cancel-"));
  try {
    const u = new Updates(
      "0.9.0",
      dir,
      {
        latest: async () => release,
        async *download() {
          yield Buffer.from("a");
          yield Buffer.from("bc");
        },
      },
      (state) => {
        if (state.percent === 33) u.cancel();
      },
    );
    await u.check();
    expect(u.state.phase).toBe("idle");
    expect(await readdir(dir)).toEqual([]);
    await expect(u.installer()).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
import { vi, afterEach } from "vitest";
import { github } from "../updates";
afterEach(() => {
  vi.unstubAllGlobals();
});

test("公開更新不傳憑證，僅跟隨 GitHub 附件的 HTTPS 轉址", async () => {
  const cdn = "https://release-assets.githubusercontent.com/example";
  const mock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(release))
    .mockResolvedValueOnce(Response.redirect(cdn, 302))
    .mockResolvedValueOnce(new Response("abc"));
  vi.stubGlobal("fetch", mock);
  const signal = new AbortController().signal;
  expect(await github.latest(signal)).toEqual(release);
  const chunks: Buffer[] = [];
  for await (const chunk of github.download(45, signal)) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toBe("abc");
  expect(mock.mock.calls.map(([url]) => url)).toEqual([
    "https://api.github.com/repos/yurychang/igo/releases/latest",
    "https://api.github.com/repos/yurychang/igo/releases/assets/45",
    cdn,
  ]);
  for (const [, options] of mock.mock.calls) {
    expect(options).toMatchObject({ credentials: "omit", redirect: "manual" });
    expect(new Headers(options?.headers).has("authorization")).toBe(false);
  }
});
test("拒絕第三方更新轉址", async () => {
  const mock = vi
    .fn()
    .mockResolvedValue(Response.redirect("https://example.com/", 302));
  vi.stubGlobal("fetch", mock);
  await expect(
    github
      .download(45, new AbortController().signal)
      [Symbol.asyncIterator]()
      .next(),
  ).rejects.toThrow("來源不符");
  expect(mock).toHaveBeenCalledTimes(1);
});
test("公開來源分辨尚未發布、無法存取及流量限制", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", mock);
  const signal = new AbortController().signal;
  expect(await github.latest(signal)).toBeNull();
  await expect(github.latest(signal)).rejects.toThrow("無法存取");
  await expect(github.latest(signal)).rejects.toThrow("上限");
});
