import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchEngines } from "./fetch-engines.mjs";
import {
  MAX_INSTALLER_BYTES,
  buildReleaseNotes,
  bumpVersion,
  buildThirdPartyNotices,
  extractChangelogSection,
  formatSha256File,
  installerNameFor,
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
    else if (flag === "--bump") opts.bump = args[++i] ?? "";
    else if (flag === "--no-test") opts.skipTest = opts.skipE2e = true;
    else if (flag === "--skip-test") opts.skipTest = true;
    else if (flag === "--skip-e2e") opts.skipE2e = true;
    else if (flag === "--skip-fetch") opts.skipFetch = true;
    else if (flag === "--allow-dirty") opts.allowDirty = true;
    else throw Error(`未知參數: ${flag}`);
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

function artifactPaths(version) {
  const dir = join(REPO_ROOT, "release", "windows", version);
  const installerName = installerNameFor(version);
  return {
    dir,
    installerName,
    installerPath: join(dir, installerName),
    sha256Path: join(dir, `${installerName}.sha256`),
    noticesPath: join(dir, "THIRD-PARTY-NOTICES.txt"),
    notesPath: join(dir, "RELEASE-NOTES.md"),
    unpackedExe: join(dir, "win-unpacked", "iGo.exe"),
    unpackedEngines: join(dir, "win-unpacked", "resources", "engines"),
  };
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
  const { version, tag, changelogSection } = stagePrepare(opts);
  const paths = artifactPaths(version);

  if (!existsSync(paths.installerPath)) {
    throw Error(`找不到安裝檔: ${paths.installerPath}`);
  }
  const size = statSync(paths.installerPath).size;
  if (size < 1 || size > MAX_INSTALLER_BYTES) {
    throw Error(`安裝檔大小不符合更新器限制 (1 B ~ 1 GiB): ${size} 位元組`);
  }

  console.log("複驗免安裝版內建引擎...");
  runNode([join(REPO_ROOT, "verify-engines.mjs"), paths.unpackedEngines]);

  console.log("計算安裝檔 SHA-256...");
  const hashHex = await sha256File(paths.installerPath);
  writeFileSync(
    paths.sha256Path,
    formatSha256File(hashHex, paths.installerName),
    "ascii",
  );
  console.log(`已寫入校驗檔: ${paths.sha256Path}`);
  console.log(`SHA-256: ${hashHex.toUpperCase()} (${size} 位元組)`);

  console.log("產生 THIRD-PARTY-NOTICES.txt...");
  const notices = buildThirdPartyNotices(REPO_ROOT);
  writeFileSync(paths.noticesPath, notices, "utf8");

  console.log("產生 RELEASE-NOTES.md...");
  const notes = buildReleaseNotes({
    version,
    changelogSection,
    installerName: paths.installerName,
    installerSize: size,
    sha256Hex: hashHex,
  });
  writeFileSync(paths.notesPath, notes, "utf8");

  return { version, tag, size, hashHex, paths };
}

function stageE2e(version) {
  const paths = artifactPaths(version);
  if (!existsSync(paths.unpackedExe)) {
    throw Error(`找不到打包版執行檔: ${paths.unpackedExe}`);
  }
  console.log(`以打包版執行 Playwright E2E: ${paths.unpackedExe}`);
  runPnpm(["exec", "playwright", "test"], {
    ...process.env,
    IGO_EXE: paths.unpackedExe,
  });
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
  console.log("=== 4/6 建置與打包 Windows x64 ===");
  runPnpm(["package:win"]);
  console.log("=== 5/6 產物校驗與產生發布附件 ===");
  await stageVerify(opts);
  if (!opts.skipE2e) {
    console.log("=== 6/6 執行打包版 Playwright E2E ===");
    stageE2e(version);
  }
  return version;
}

async function stageVerifyPublished(opts) {
  const version = readPackageVersion();
  const { tag } = validateVersionAndTag(version, opts.tag);
  const paths = artifactPaths(version);
  if (!existsSync(paths.installerPath)) {
    throw Error(`找不到本機安裝檔以供比對: ${paths.installerPath}`);
  }
  const expectedSize = statSync(paths.installerPath).size;
  const expectedSha256 = await sha256File(paths.installerPath);

  let release;
  if (opts.draft) {
    const raw = runGh(
      ["release", "view", tag, "--json", "isDraft,isPrerelease,tagName,assets"],
      true,
    );
    release = JSON.parse(raw);
  } else {
    const raw = runGh(
      ["api", `repos/{owner}/{repo}/releases/tags/${tag}`],
      true,
    );
    release = JSON.parse(raw);
  }

  verifyPublishedRelease({
    release,
    version,
    expectedSize,
    expectedSha256,
    expectDraft: opts.draft,
  });

  if (!opts.draft) {
    const latestRaw = runGh(
      ["api", "repos/{owner}/{repo}/releases/latest"],
      true,
    );
    const latest = JSON.parse(latestRaw);
    if (latest.tag_name !== tag) {
      throw Error(
        `releases/latest 指向 ${latest.tag_name}，與本次發布標籤 ${tag} 不符`,
      );
    }
  }

  console.log(
    `遠端 GitHub Release (${tag}) 核對通過: 狀態=${opts.draft ? "draft" : "latest"}，大小與 SHA-256 一致`,
  );
}

async function stagePublish(opts) {
  const { version, tag, paths } = await stageVerify(opts);
  const assets = [paths.installerPath, paths.sha256Path, paths.noticesPath];
  const existing = getExistingRelease(tag);

  if (existing && !existing.isDraft) {
    throw Error(
      `GitHub Release ${tag} 已是正式版，禁止覆蓋既有正式版本；請遞增版本號後重新發布`,
    );
  }

  const title = `iGo ${tag}`;
  if (existing && existing.isDraft) {
    console.log(`更新既有草稿 Release ${tag}...`);
    runGh(["release", "upload", tag, ...assets, "--clobber"]);
    const editArgs = [
      "release",
      "edit",
      tag,
      "--title",
      title,
      "--notes-file",
      paths.notesPath,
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
      paths.notesPath,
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

  await stageVerifyPublished(opts);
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
      await stagePublish(opts);
      break;
    case "verify-published":
      await stageVerifyPublished(opts);
      break;
    case "all": {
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
        await stagePublish(opts);
      } else {
        console.log(
          `本機發布打包與驗證完成 (release/windows/${version}/)。若要發布請加上 --publish，或推送 v${version} tag 觸發 GitHub Actions。`,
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
