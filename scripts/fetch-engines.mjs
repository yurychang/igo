import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, readFileSync, statSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  unlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { buildMacEngines } from "./build-engines-mac.mjs";
import { parseEngineSources, sha256File } from "./release-lib.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  let root = join(REPO_ROOT, "engines");
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--force") {
      force = true;
    } else if (argv[i] === "--root" && argv[i + 1]) {
      root = resolve(argv[++i]);
    } else {
      throw Error(`未知參數: ${argv[i]}`);
    }
  }
  return { root, force };
}

export async function downloadWithHash(url, destPath, expectedSha256) {
  const maxAttempts = 3;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const partial = `${destPath}.part`;
    try {
      const response = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": "iGo-release-fetcher" },
      });
      if (!response.ok || !response.body) {
        throw Error(`HTTP ${response.status} ${response.statusText}`);
      }
      const hash = createHash("sha256");
      await pipeline(
        async function* () {
          for await (const chunk of response.body) {
            hash.update(chunk);
            yield chunk;
          }
        },
        createWriteStream(partial),
      );
      const actual = hash.digest("hex");
      if (actual !== expectedSha256) {
        throw Error(
          `SHA-256 不符: 預期 ${expectedSha256}，實際 ${actual}`,
        );
      }
      await rename(partial, destPath);
      return;
    } catch (err) {
      lastError = err;
      await unlink(partial).catch(() => {});
      if (attempt < maxAttempts) {
        console.warn(
          `下載失敗 (第 ${attempt}/${maxAttempts} 次): ${url} -> ${err.message}，稍後重試...`,
        );
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  }
  throw Error(`下載失敗 (${url}): ${lastError?.message}`);
}

export async function extractZipFlat(zipPath, targetDir) {
  const tempExtract = await mkdtemp(join(tmpdir(), "igo-engine-"));
  try {
    if (process.platform === "win32") {
      const tarExe = join(
        process.env.SystemRoot ?? "C:\\Windows",
        "System32",
        "tar.exe",
      );
      execFileSync(tarExe, ["-xf", zipPath, "-C", tempExtract], {
        stdio: "inherit",
      });
    } else {
      execFileSync("unzip", ["-q", "-o", zipPath, "-d", tempExtract], {
        stdio: "inherit",
      });
    }

    let sourceDir = tempExtract;
    const entries = await readdir(tempExtract, { withFileTypes: true });
    if (entries.length === 1 && entries[0].isDirectory()) {
      const nested = join(tempExtract, entries[0].name);
      if (existsSync(join(nested, "katago.exe"))) {
        sourceDir = nested;
      }
    }
    if (!existsSync(join(sourceDir, "katago.exe"))) {
      throw Error(`解壓縮後找不到 katago.exe: ${zipPath}`);
    }

    await rm(targetDir, { recursive: true, force: true });
    await mkdir(targetDir, { recursive: true });
    await cp(sourceDir, targetDir, { recursive: true });
  } finally {
    await rm(tempExtract, { recursive: true, force: true });
  }
}

export async function fetchEngines({
  root = join(REPO_ROOT, "engines"),
  force = false,
} = {}) {
  const sourcesPath = join(root, "SOURCES.md");
  const mac = process.platform === "darwin";
  const items = parseEngineSources(readFileSync(sourcesPath, "utf8")).filter(
    (item) => !mac || item.kind === "file",
  );
  const workDir = await mkdtemp(join(tmpdir(), "igo-downloads-"));

  try {
    for (const item of items) {
      const dest = join(root, item.path);
      if (item.kind === "file") {
        if (!force && existsSync(dest) && statSync(dest).isFile()) {
          const existingHash = await sha256File(dest);
          if (existingHash === item.sha256) {
            console.log(`略過 ${item.path} (已存在且 SHA-256 相符)`);
            continue;
          }
          console.log(`${item.path} 雜湊不符，重新下載...`);
        }
        console.log(`下載 ${item.path} <- ${item.url}`);
        await downloadWithHash(item.url, dest, item.sha256);
        console.log(`已完成並驗證 ${item.path}`);
      } else {
        const exePath = join(dest, "katago.exe");
        if (!force && existsSync(exePath) && statSync(exePath).size > 0) {
          console.log(`略過 ${item.path}/ (已存在 katago.exe)`);
          continue;
        }
        const zipPath = join(workDir, item.filename);
        console.log(`下載 ${item.path} <- ${item.url}`);
        await downloadWithHash(item.url, zipPath, item.sha256);
        console.log(`解壓縮至 ${item.path}/`);
        await extractZipFlat(zipPath, dest);
        console.log(`已完成並驗證 ${item.path}/`);
      }
    }
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
  if (mac) await buildMacEngines({ root, force });
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const opts = parseArgs(process.argv.slice(2));
  await fetchEngines(opts);
}
