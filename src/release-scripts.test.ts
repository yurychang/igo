import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { extractZipFlat } from "../scripts/fetch-engines.mjs";
import {
  MAX_INSTALLER_BYTES,
  buildReleaseNotes,
  buildThirdPartyNotices,
  bumpVersion,
  releaseChangelog,
  replaceVersion,
  extractChangelogSection,
  formatSha256File,
  installerNameFor,
  parseEngineSources,
  parseMacEngineSources,
  validateVersionAndTag,
  verifyPublishedRelease,
} from "../scripts/release-lib.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "..");

describe("release-lib", () => {
  test("驗證版本格式與 tag 一致性", () => {
    expect(validateVersionAndTag("0.7.0", "v0.7.0")).toEqual({
      version: "0.7.0",
      tag: "v0.7.0",
    });
    expect(validateVersionAndTag("1.2.3")).toEqual({
      version: "1.2.3",
      tag: "v1.2.3",
    });
    expect(() => validateVersionAndTag("0.7.0-beta.1")).toThrow(/版本格式/);
    expect(() => validateVersionAndTag("0.7.0", "v0.7.1")).toThrow(/不一致/);
  });

  test("依層級遞增版本號", () => {
    expect(bumpVersion("0.9.1", "patch")).toBe("0.9.2");
    expect(bumpVersion("0.9.1", "minor")).toBe("0.10.0");
    expect(bumpVersion("0.9.1", "major")).toBe("1.0.0");
    expect(() => bumpVersion("0.9.1", "")).toThrow(/--bump/);
  });

  test("升版時改寫未發布區段與版號", () => {
    const markdown = "# 紀錄\n\n## 未發布\n\n- 修正\n";
    expect(releaseChangelog(markdown, "0.9.2", true)).toContain(
      "## [v0.9.2](https://github.com/yurychang/igo/releases/tag/v0.9.2) · Windows x64、macOS arm64 正式發布\n",
    );
    expect(() => releaseChangelog("## 未發布\n", "0.9.2", true)).toThrow(
      /為空/,
    );
    expect(() => releaseChangelog("# 紀錄\n", "0.9.2", true)).toThrow(/未發布/);
    expect(
      replaceVersion(
        "v0.9.1 iGo-Setup-0.9.1-x64.exe 10.9.1 0.9.10",
        "0.9.1",
        "0.9.2",
      ),
    ).toBe("v0.9.2 iGo-Setup-0.9.2-x64.exe 10.9.1 0.9.10");
  });

  test("解析實際 engines/SOURCES.md 產生官方下載網址與 SHA-256", () => {
    const markdown = readFileSync(
      resolve(REPO_ROOT, "engines/SOURCES.md"),
      "utf8",
    );
    const items = parseEngineSources(markdown);
    expect(items).toHaveLength(4);
    expect(items.find((i) => i.path === "eigen")).toMatchObject({
      kind: "zip",
      filename: "katago-v1.19.0-eigen-windows-x64.zip",
      url: "https://github.com/lightvector/KataGo/releases/download/v1.19.0/katago-v1.19.0-eigen-windows-x64.zip",
    });
    expect(items.find((i) => i.path === "model.bin.gz")).toMatchObject({
      kind: "file",
      url: "https://github.com/lightvector/KataGo/releases/download/v1.4.5/g170e-b20c256x2-s5303129600-d1228401921.bin.gz",
    });
    expect(items.find((i) => i.path === "human.bin.gz")).toMatchObject({
      kind: "file",
      url: "https://github.com/lightvector/KataGo/releases/download/v1.15.0/b18c384nbt-humanv0.bin.gz",
    });
  });

  test("解析 macOS 建置來源，且與 Windows 使用相同的 KataGo 版本", () => {
    const markdown = readFileSync(
      resolve(REPO_ROOT, "engines", "SOURCES.md"),
      "utf8",
    );
    const sources = parseMacEngineSources(markdown);
    const windows = parseEngineSources(markdown).find(
      (i) => i.path === "eigen",
    )!;
    const version = windows.url.match(/download\/(v[\d.]+)\//)![1];
    expect(sources.katago.url).toContain(`/tags/${version}.tar.gz`);
    expect(() =>
      parseMacEngineSources(markdown.replace("| protobuf |", "| other |")),
    ).toThrow(/protobuf/);
  });

  test("從實際 CHANGELOG.md 擷取當前版本變更紀錄", () => {
    const pkg = JSON.parse(
      readFileSync(resolve(REPO_ROOT, "package.json"), "utf8"),
    );
    const changelog = readFileSync(resolve(REPO_ROOT, "CHANGELOG.md"), "utf8");
    const section = extractChangelogSection(changelog, pkg.version);
    expect(section.length).toBeGreaterThan(20);
    expect(section).not.toContain("## [v0.6.2]");
    expect(() => extractChangelogSection(changelog, "9.9.9")).toThrow(
      /找不到 v9\.9\.9/,
    );
  });

  test("產生 THIRD-PARTY-NOTICES.txt 與標準 SHA-256 校驗格式", () => {
    const notices = buildThirdPartyNotices(REPO_ROOT);
    for (const heading of [
      "=== react ===",
      "=== react-dom ===",
      "=== zustand ===",
      "=== lucide-react ===",
      "=== tailwindcss ===",
      "=== KataGo ===",
    ]) {
      expect(notices).toContain(heading);
    }
    expect(notices).toContain("LICENSES.chromium.html");

    const hash = "a".repeat(64);
    expect(formatSha256File(hash, installerNameFor("0.7.0"))).toBe(
      `${"A".repeat(64)}  iGo-Setup-0.7.0-x64.exe\n`,
    );
    expect(() => formatSha256File("invalid", "a.exe")).toThrow(/無效/);
  });

  test("組合 Release Notes 並核對遠端 Release 附件與 digest", () => {
    const hash = "b".repeat(64);
    const size = 307_865_813;
    const installerName = installerNameFor("0.7.0");
    const installers = [{ name: installerName, size, sha256: hash }];
    const notes = buildReleaseNotes({
      version: "0.7.0",
      changelogSection: "- 新增自動化發布流程",
      installers,
    });
    expect(notes).toContain("## iGo v0.7.0 (Windows x64)");
    expect(notes).toContain(hash.toUpperCase());

    const validRelease = {
      tag_name: "v0.7.0",
      draft: false,
      prerelease: false,
      assets: [
        {
          name: installerName,
          state: "uploaded",
          size,
          digest: `sha256:${hash}`,
        },
        { name: `${installerName}.sha256`, state: "uploaded", size: 91 },
        { name: "THIRD-PARTY-NOTICES.txt", state: "uploaded", size: 9148 },
      ],
    };
    expect(() =>
      verifyPublishedRelease({
        release: validRelease,
        version: "0.7.0",
        installers,
        expectDraft: false,
      }),
    ).not.toThrow();

    expect(() =>
      verifyPublishedRelease({
        release: {
          ...validRelease,
          assets: validRelease.assets.slice(0, 2),
        },
        version: "0.7.0",
        installers,
      }),
    ).toThrow(/THIRD-PARTY-NOTICES\.txt/);

    expect(() =>
      verifyPublishedRelease({
        release: {
          ...validRelease,
          assets: [
            {
              ...validRelease.assets[0],
              digest: `sha256:${"c".repeat(64)}`,
            },
            ...validRelease.assets.slice(1),
          ],
        },
        version: "0.7.0",
        installers,
      }),
    ).toThrow(/digest 不符/);

    expect(() =>
      verifyPublishedRelease({
        release: {
          ...validRelease,
          assets: [
            {
              ...validRelease.assets[0],
              size: MAX_INSTALLER_BYTES + 1,
            },
            ...validRelease.assets.slice(1),
          ],
        },
        version: "0.7.0",
        installers: [{ ...installers[0], size: MAX_INSTALLER_BYTES + 1 }],
      }),
    ).toThrow(/1 GiB/);
  });

  test("Windows 與 macOS 安裝檔一起列入發布說明並逐一核對", () => {
    const version = "1.2.3";
    const installers = (["win32", "darwin"] as const).map((platform, i) => ({
      name: installerNameFor(version, platform),
      size: 1000 + i,
      sha256: String(i).repeat(64),
    }));
    expect(installers[1].name).toBe("iGo-1.2.3-arm64.dmg");
    const notes = buildReleaseNotes({
      version,
      changelogSection: "- 變更",
      installers,
    });
    expect(notes).toContain("## iGo v1.2.3 (Windows x64、macOS arm64)");
    for (const { name, sha256 } of installers) {
      expect(notes).toContain(name);
      expect(notes).toContain(sha256);
    }
    expect(notes).toContain("強制打開");
    expect(
      buildReleaseNotes({
        version,
        changelogSection: "- 變更",
        installers: installers.slice(0, 1),
      }),
    ).not.toContain("macOS");

    const assets = [
      ...installers.flatMap(({ name, size, sha256 }) => [
        { name, size, digest: `sha256:${sha256}` },
        { name: `${name}.sha256`, size: 90 },
      ]),
      { name: "THIRD-PARTY-NOTICES.txt", size: 9000 },
    ];
    const verify = (remote: typeof assets) =>
      verifyPublishedRelease({
        release: { tag_name: "v1.2.3", assets: remote },
        version,
        installers,
      });
    expect(() => verify(assets)).not.toThrow();
    expect(() =>
      verify(assets.filter((a) => a.name !== installers[1].name)),
    ).toThrow(/缺少必要附件: iGo-1\.2\.3-arm64\.dmg/);
    expect(() =>
      verify(
        assets.map((a) =>
          a.name === installers[1].name ? { ...a, size: 1 } : a,
        ),
      ),
    ).toThrow(/arm64\.dmg.*預期 1001/);
  });

  test.runIf(process.platform === "win32")(
    "Windows bsdtar 可解壓 zip 並平鋪單層子目錄中的 katago.exe",
    async () => {
      const work = mkdtempSync(join(tmpdir(), "igo-zip-test-"));
      try {
        const srcRoot = join(work, "src");
        const nested = join(srcRoot, "katago-nested");
        mkdirSync(nested, { recursive: true });
        writeFileSync(join(nested, "katago.exe"), "stub-katago", "utf8");
        writeFileSync(join(nested, "README.txt"), "readme", "utf8");

        const zipPath = join(work, "sample.zip");
        const tarExe = join(
          process.env.SystemRoot ?? "C:\\Windows",
          "System32",
          "tar.exe",
        );
        execFileSync(
          tarExe,
          ["-a", "-c", "-f", zipPath, "-C", srcRoot, "katago-nested"],
          { stdio: "ignore" },
        );

        const targetDir = join(work, "out");
        await extractZipFlat(zipPath, targetDir);
        expect(existsSync(join(targetDir, "katago.exe"))).toBe(true);
        expect(readFileSync(join(targetDir, "katago.exe"), "utf8")).toBe(
          "stub-katago",
        );
        expect(existsSync(join(targetDir, "README.txt"))).toBe(true);
      } finally {
        rmSync(work, { recursive: true, force: true });
      }
    },
  );
});
