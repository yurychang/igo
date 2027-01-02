import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchEngines } from "./fetch-engines.mjs";
import {
  MAX_INSTALLER_BYTES,
  PLATFORMS,
  buildReleaseNotes,
  bumpVersion,
  buildThirdPartyNotices,
  extractChangelogSection,
  formatSha256File,
  releaseChangelog,
  replaceVersion,
  sha256File,
  validateVersionAndTag,
  verifyPublishedRelease,
} from "./release-lib.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = [...argv];
  let stage = "all";
  if (args[0] && !args[0].startsWith("--")) {
    stage = args.shift();
  }
  const opts = {
    stage,
    tag: undefined,
    target: undefined,
    publish: false,
    draft: false,
    dryRun: false,
    skipTest: false,
    skipE2e: false,
    skipFetch: false,
    allowDirty: false,
    bump: undefined,
  };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === "--tag" && args[i + 1]) opts.tag = args[++i];
    else if (flag === "--target" && args[i + 1]) opts.target = args[++i];
    else if (flag === "--publish") opts.publish = true;
    else if (flag === "--draft") opts.draft = true;
    else if (flag === "--dry-run") opts.dryRun = true;
    else if (flag === "--bump") opts.bump = args[++i] ?? "";
    else if (flag === "--no-test") opts.skipTest = opts.skipE2e = true;
    else if (flag === "--skip-test") opts.skipTest = true;
    else if (flag === "--skip-e2e") opts.skipE2e = true;
    else if (flag === "--skip-fetch") opts.skipFetch = true;
    else if (flag === "--allow-dirty") opts.allowDirty = true;
    else throw Error(`未知參數: ${flag}`);
  }
  if (opts.dryRun && opts.stage !== "publish") {
    throw Error("--dry-run 只能用於 publish 階段");
  }
  if (opts.bump !== undefined) {
    if (opts.stage !== "all") throw Error("--bump 只能用於完整發布流程");
    if (opts.allowDirty) throw Error("--bump 不可搭配 --allow-dirty");
    if (opts.tag) throw Error("--bump 不可搭配 --tag");
  }
  return opts;
}

function runPnpm(args, env = process.env) {
  if (process.platform === "win32") {
    execFileSync("cmd.exe", ["/d", "/s", "/c", "pnpm", ...args], {
      cwd: REPO_ROOT,
      stdio: "inherit",
      env,
    });
  } else {
    execFileSync("pnpm", args, {
      cwd: REPO_ROOT,
      stdio: "inherit",
      env,
    });
  }
}

function runNode(args, env = process.env) {
  execFileSync(process.execPath, args, {
    cwd: REPO_ROOT,
    stdio: "inherit",
    env,
  });
}

function runGh(args, capture = false) {
  return execFileSync("gh", args, {
    cwd: REPO_ROOT,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
  });
}

function readPackageVersion() {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
  return pkg.version;
}

function currentPlatform() {
  const platform = PLATFORMS[process.platform];
  if (!platform) throw Error("此階段只能在 Windows 或 macOS 執行");
  return platform;
}

function artifactPaths(version, platform) {
  const dir = join(REPO_ROOT, "release", platform.dir, version);
  const installerName = platform.installerName(version);
  return {
    installerName,
    installerPath: join(dir, installerName),
    sha256Path: join(dir, `${installerName}.sha256`),
    noticesPath: join(dir, "THIRD-PARTY-NOTICES.txt"),
    notesPath: join(dir, "RELEASE-NOTES.md"),
    app: platform.app && join(dir, platform.app),
    exe: join(dir, platform.exe),
    licenses: join(dir, platform.licenses),
    engines: join(dir, platform.engines),
  };
}

async function readInstaller(paths) {
  if (!existsSync(paths.installerPath)) {
    throw Error(`找不到安裝檔: ${paths.installerPath}`);
  }
  const size = statSync(paths.installerPath).size;
  if (size < 1 || size > MAX_INSTALLER_BYTES) {
    throw Error(`安裝檔大小不符合更新器限制 (1 B ~ 1 GiB): ${size} 位元組`);
  }
  const sha256 = await sha256File(paths.installerPath);
  return { name: paths.installerName, size, sha256 };
}

function stagePrepare(opts) {
  const version = readPackageVersion();
  const { tag } = validateVersionAndTag(version, opts.tag);
  const changelog = readFileSync(join(REPO_ROOT, "CHANGELOG.md"), "utf8");
  const section = extractChangelogSection(changelog, version);
  console.log(`版本核對通過: ${tag} (CHANGELOG 區段 ${section.length} 字元)`);
  return { version, tag, changelogSection: section };
}

async function stageVerify(opts) {
  const { version, changelogSection } = stagePrepare(opts);
  const paths = artifactPaths(version, currentPlatform());
  const installer = await readInstaller(paths);

  console.log("複驗打包版內建引擎與授權檔...");
  runNode([join(REPO_ROOT, "verify-engines.mjs"), paths.engines]);
  for (const name of ["LICENSE.electron.txt", "LICENSES.chromium.html"]) {
    if (!existsSync(join(paths.licenses, name))) {
      throw Error(`打包版缺少授權檔: ${name}`);
    }
  }
  if (paths.app) {
    console.log("複驗 App 簽章與 DMG...");
    for (const [file, args] of [
      ["/usr/bin/codesign", ["--verify", "--deep", "--strict", paths.app]],
      ["/usr/bin/hdiutil", ["verify", "-quiet", paths.installerPath]],
    ])
      execFileSync(file, args, { stdio: "inherit", timeout: 300_000 });
  }

  writeFileSync(
    paths.sha256Path,
    formatSha256File(installer.sha256, installer.name),
    "ascii",
  );
  console.log(`已寫入校驗檔: ${paths.sha256Path}`);
  console.log(
    `SHA-256: ${installer.sha256.toUpperCase()} (${installer.size} 位元組)`,
  );

  console.log("產生 THIRD-PARTY-NOTICES.txt 與 RELEASE-NOTES.md...");
  writeFileSync(paths.noticesPath, buildThirdPartyNotices(REPO_ROOT), "utf8");
  writeFileSync(
    paths.notesPath,
    buildReleaseNotes({ version, changelogSection, installers: [installer] }),
    "utf8",
  );
}

function stageE2e(version) {
  const { exe } = artifactPaths(version, currentPlatform());
  if (!existsSync(exe)) {
    throw Error(`找不到打包版執行檔: ${exe}`);
  }
  console.log(`以打包版執行 Playwright E2E: ${exe}`);
  runPnpm(["exec", "playwright", "test"], { ...process.env, IGO_EXE: exe });
}

function ensureCleanWorktree(allowDirty) {
  if (allowDirty) return;
  const status = execFileSync("git", ["status", "--porcelain"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  }).trim();
  if (status) {
    throw Error(
      "Git 工作目錄有未提交變更，請先提交或加上 --allow-dirty 再發布",
    );
  }
}

function getExistingRelease(tag) {
  try {
    const raw = runGh(
      ["release", "view", tag, "--json", "isDraft,isPrerelease,tagName,assets"],
      true,
    );
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GCM_INTERACTIVE: "never",
    },
    timeout: 120_000,
  });
}

function ensureNotReleased(tag) {
  const existing = getExistingRelease(tag);
  if (existing && !existing.isDraft) {
    throw Error(
      `GitHub Release ${tag} 已是正式版，禁止覆蓋既有正式版本；請加上 --bump patch|minor|major 遞增版本號`,
    );
  }
}

// 寫入新版號，回傳提交與還原用的操作
function applyBump(opts) {
  const from = readPackageVersion();
  const to = bumpVersion(from, opts.bump);
  const published = opts.publish && !opts.draft;
  const originals = new Map();
  const updates = new Map();
  const edit = (name, transform) => {
    const text = readFileSync(join(REPO_ROOT, name), "utf8");
    originals.set(name, text);
    updates.set(name, transform(text));
  };

  edit("package.json", (text) =>
    text.replace(`"version": "${from}"`, `"version": "${to}"`),
  );
  edit("CHANGELOG.md", (text) => releaseChangelog(text, to, published));
  if (published) {
    edit("README.md", (text) => replaceVersion(text, from, to));
  }
  if (opts.publish) {
    ensureNotReleased(`v${to}`);
    runGit(["push", "--dry-run", "origin", "HEAD"]);
  }

  const write = (files) => {
    for (const [name, text] of files) {
      writeFileSync(join(REPO_ROOT, name), text, "utf8");
    }
  };
  write(updates);
  console.log(`版本號 ${from} -> ${to}`);
  return {
    restore: () => write(originals),
    commit: () => {
      runGit(["commit", "-m", `發布 iGo v${to}`, "--", ...updates.keys()]);
      if (opts.publish) runGit(["push", "origin", "HEAD"]);
    },
  };
}

async function buildAndVerify(opts) {
  if (!opts.skipFetch) {
    console.log("=== 1/6 檢查與取得 KataGo 資源 ===");
    await fetchEngines();
  }
  console.log("=== 2/6 核對版本與 CHANGELOG ===");
  const { version } = stagePrepare(opts);
  if (!opts.skipTest) {
    console.log("=== 3/6 執行單元與整合測試 ===");
    runPnpm(["test"]);
  }
  const platform = currentPlatform();
  console.log(`=== 4/6 建置與打包 ${platform.label} ===`);
  runPnpm([platform.script]);
  console.log("=== 5/6 產物校驗與產生發布附件 ===");
  await stageVerify(opts);
  if (!opts.skipE2e) {
    console.log("=== 6/6 執行打包版 Playwright E2E ===");
    stageE2e(version);
  }
  return version;
}

function fetchPublishedRelease(tag) {
  return JSON.parse(
    runGh(["api", `repos/{owner}/{repo}/releases/tags/${tag}`], true),
  );
}

function checkRemoteRelease({ version, tag, installers, draft }) {
  const release = draft ? getExistingRelease(tag) : fetchPublishedRelease(tag);
  if (!release) throw Error(`找不到 GitHub Release ${tag}`);
  verifyPublishedRelease({ release, version, installers, expectDraft: draft });

  if (!draft) {
    const latest = JSON.parse(
      runGh(["api", "repos/{owner}/{repo}/releases/latest"], true),
    );
    if (latest.tag_name !== tag) {
      throw Error(
        `releases/latest 指向 ${latest.tag_name}，與本次發布標籤 ${tag} 不符`,
      );
    }
  }

  console.log(
    `遠端 GitHub Release (${tag}) 核對通過: 狀態=${draft ? "draft" : "latest"}，大小與 SHA-256 一致`,
  );
}

async function stageVerifyPublished(opts) {
  const version = readPackageVersion();
  const { tag } = validateVersionAndTag(version, opts.tag);
  const installer = await readInstaller(
    artifactPaths(version, currentPlatform()),
  );
  checkRemoteRelease({
    version,
    tag,
    installers: [installer],
    draft: opts.draft,
  });
}

// 本機 release:win --publish 只發布 Windows 版，標籤觸發的 CI 再補上其他平台。
// 已發布的安裝檔一律保留，只上傳缺少的。
function appendToPublished({ version, tag, changelogSection, builds }) {
  const remote = fetchPublishedRelease(tag).assets;
  const installers = [];
  const files = [];
  for (const { paths, installer } of builds) {
    const asset = remote.find((a) => a.name === installer.name);
    if (asset) {
      if (!/^sha256:[a-f0-9]{64}$/.test(asset.digest ?? "")) {
        throw Error(`遠端安裝檔缺少 sha256 digest: ${asset.name}`);
      }
      installers.push({
        name: asset.name,
        size: asset.size,
        sha256: asset.digest.slice(7),
      });
    } else {
      installers.push(installer);
      files.push(paths.installerPath, paths.sha256Path);
    }
  }
  if (!files.length) {
    console.log(`${tag} 已是正式版且安裝檔齊全，略過發布`);
    return;
  }
  console.log(`${tag} 已是正式版，補上缺少的安裝檔...`);
  const { notesPath } = builds[0].paths;
  writeFileSync(
    notesPath,
    buildReleaseNotes({ version, changelogSection, installers }),
    "utf8",
  );
  runGh(["release", "upload", tag, ...files]);
  runGh(["release", "edit", tag, "--notes-file", notesPath]);
  checkRemoteRelease({ version, tag, installers, draft: false });
}

// 使用 verify 階段產生的檔案，不需要打包版資料夾，可在任何平台執行
async function stagePublish(opts, platforms) {
  const { version, tag, changelogSection } = stagePrepare(opts);
  const builds = [];
  for (const platform of platforms) {
    const paths = artifactPaths(version, platform);
    const installer = await readInstaller(paths);
    if (
      readFileSync(paths.sha256Path, "ascii") !==
      formatSha256File(installer.sha256, installer.name)
    ) {
      throw Error(`安裝檔與校驗檔不符: ${installer.name}`);
    }
    console.log(`已核對 ${installer.name} (${installer.size} 位元組)`);
    builds.push({ paths, installer });
  }
  const installers = builds.map((b) => b.installer);
  const { notesPath, noticesPath } = builds[0].paths;
  if (!existsSync(noticesPath)) throw Error(`找不到 ${noticesPath}`);
  const notes = buildReleaseNotes({ version, changelogSection, installers });
  writeFileSync(notesPath, notes, "utf8");

  if (opts.dryRun) {
    console.log(`演練完成，未發布 ${tag}。發布說明如下:\n\n${notes}`);
    return;
  }

  const existing = getExistingRelease(tag);
  if (existing && !existing.isDraft) {
    if (opts.stage !== "publish") {
      throw Error(
        `GitHub Release ${tag} 已是正式版，禁止覆蓋既有正式版本；請遞增版本號後重新發布`,
      );
    }
    // 沒有標籤時目前的原始碼可能比正式版新，不可補進去
    if (opts.tag) {
      appendToPublished({ version, tag, changelogSection, builds });
    } else {
      console.log(`${tag} 已是正式版，略過發布`);
    }
    return;
  }

  const assets = [
    ...builds.flatMap(({ paths }) => [paths.installerPath, paths.sha256Path]),
    noticesPath,
  ];
  const title = `iGo ${tag}`;
  if (existing) {
    console.log(`更新既有草稿 Release ${tag}...`);
    runGh(["release", "upload", tag, ...assets, "--clobber"]);
    const editArgs = [
      "release",
      "edit",
      tag,
      "--title",
      title,
      "--notes-file",
      notesPath,
    ];
    if (!opts.draft) {
      editArgs.push("--draft=false", "--latest");
    }
    runGh(editArgs);
  } else {
    console.log(
      `建立 GitHub Release ${tag} (${opts.draft ? "草稿" : "Latest 正式版"})...`,
    );
    const createArgs = [
      "release",
      "create",
      tag,
      ...assets,
      "--title",
      title,
      "--notes-file",
      notesPath,
    ];
    const targetSha =
      opts.target ??
      execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }).trim();
    if (!opts.tag && targetSha) {
      createArgs.push("--target", targetSha);
    }
    if (opts.draft) {
      createArgs.push("--draft");
    } else {
      createArgs.push("--latest");
    }
    runGh(createArgs);
  }

  checkRemoteRelease({ version, tag, installers, draft: opts.draft });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  switch (opts.stage) {
    case "prepare":
      stagePrepare(opts);
      break;
    case "verify":
      await stageVerify(opts);
      break;
    case "e2e": {
      const version = readPackageVersion();
      stageE2e(version);
      break;
    }
    case "publish":
      await stagePublish(opts, Object.values(PLATFORMS));
      break;
    case "verify-published":
      await stageVerifyPublished(opts);
      break;
    case "all": {
      // 更新器要求最新正式版必須有 Windows 安裝檔，不可只發布 Mac 版
      if (opts.publish && process.platform !== "win32") {
        throw Error(
          "只能在 Windows 本機發布，其他平台請推送標籤由 GitHub Actions 發布",
        );
      }
      if (opts.publish || opts.bump !== undefined) {
        ensureCleanWorktree(opts.allowDirty);
      }
      let bump;
      if (opts.bump !== undefined) {
        bump = applyBump(opts);
      } else if (opts.publish) {
        ensureNotReleased(`v${readPackageVersion()}`);
      }
      let version;
      try {
        version = await buildAndVerify(opts);
      } catch (error) {
        bump?.restore();
        throw error;
      }
      bump?.commit();
      if (opts.publish) {
        console.log("=== 發布至 GitHub Releases ===");
        await stagePublish(opts, [currentPlatform()]);
      } else {
        console.log(
          `本機發布打包與驗證完成 (release/${currentPlatform().dir}/${version}/)。若要發布請加上 --publish，或推送 v${version} tag 觸發 GitHub Actions。`,
        );
      }
      break;
    }
    default:
      throw Error(
        `未知階段: ${opts.stage} (可用: prepare, verify, e2e, publish, verify-published, all)`,
      );
  }
}

await main();
