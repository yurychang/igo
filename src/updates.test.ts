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
