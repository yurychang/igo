import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const VERSION_PATTERN =
  /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export const MAX_INSTALLER_BYTES = 1024 ** 3;

export function installerNameFor(version) {
  return `iGo-Setup-${version}-x64.exe`;
}

export function validateVersionAndTag(version, tag) {
  if (typeof version !== "string" || !VERSION_PATTERN.test(version)) {
    throw Error(`package.json 版本格式不正確: ${version} (需為 X.Y.Z)`);
  }
  const expectedTag = `v${version}`;
  if (tag !== undefined && tag !== "") {
    if (tag !== expectedTag) {
      throw Error(
        `Git 標籤 (${tag}) 與 package.json 版本 (${version}) 不一致，預期為 ${expectedTag}`,
      );
    }
  }
  return { version, tag: expectedTag };
}

export const BUMP_LEVELS = ["major", "minor", "patch"];

export function bumpVersion(version, level) {
  validateVersionAndTag(version);
  const index = BUMP_LEVELS.indexOf(level);
  if (index === -1) {
    throw Error(`--bump 只接受 patch、minor 或 major: ${level}`);
  }
  return version
    .split(".")
    .map(Number)
    .map((n, i) => (i < index ? n : i === index ? n + 1 : 0))
    .join(".");
}

export function releaseChangelog(markdown, version, published) {
  const heading = /^##[ \t]+未發布[ \t]*(?=\r?$)/m;
  if (!heading.test(markdown)) {
    throw Error("CHANGELOG.md 找不到「## 未發布」區段，無法升版");
  }
  const suffix = published ? "Windows x64 正式發布" : "Windows x64";
  const updated = markdown.replace(
    heading,
    `## [v${version}](https://github.com/yurychang/igo/releases/tag/v${version}) · ${suffix}`,
  );
  extractChangelogSection(updated, version);
  return updated;
}

export function replaceVersion(text, from, to) {
  const escaped = from.replaceAll(".", "\\.");
  return text.replace(new RegExp(`(?<![\\d.])${escaped}(?!\\.?\\d)`, "g"), to);
}

const MAC_SOURCES_HEADING = /^## macOS arm64 建置來源[ \t]*\r?$/m;

export function parseMacEngineSources(markdown) {
  const section = markdown.split(MAC_SOURCES_HEADING)[1];
  if (!section) throw Error("engines/SOURCES.md 缺少 macOS 建置來源");
  const sources = {};
  for (const [, name, url, sha256] of section.matchAll(
    /^\| (\S+) \| (https:\/\/\S+) \| ([a-f0-9]{64}) \|/gm,
  ))
    sources[name] = { url, sha256 };
  for (const name of [
    "katago",
    "eigen",
    "abseil",
    "protobuf",
    "pkgconf",
    "cmake",
    "ninja",
  ])
    if (!sources[name]) throw Error(`engines/SOURCES.md 缺少必要項目: ${name}`);
  return sources;
}

export function parseEngineSources(markdown) {
  markdown = markdown.split(MAC_SOURCES_HEADING)[0];
  const engineReleaseMatch = markdown.match(
    /https:\/\/github\.com\/([^/\s)]+)\/([^/\s)]+)\/releases\/tag\/([^\s)]+)/,
  );
  if (!engineReleaseMatch) {
    throw Error("無法從 engines/SOURCES.md 解析 KataGo 上游版本連結");
  }
  const [, defaultOwner, defaultRepo, defaultTag] = engineReleaseMatch;
  const items = [];

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) continue;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 3) continue;
    const [targetPath, upstreamCell, hashCell] = cols;
    if (
      !targetPath ||
      targetPath === "路徑" ||
      targetPath.startsWith("---") ||
      !/^[a-f0-9]{64}$/i.test(hashCell)
    ) {
      continue;
    }

    const linkMatch = upstreamCell.match(
      /^\[([^\]]+)\]\((https:\/\/github\.com\/([^/\s)]+)\/([^/\s)]+)\/releases\/tag\/([^\s)]+))\)$/,
    );
    let filename;
    let url;
    if (linkMatch) {
      const [, name, , owner, repo, tag] = linkMatch;
      filename = name;
      url = `https://github.com/${owner}/${repo}/releases/download/${tag}/${name}`;
    } else {
      filename = upstreamCell;
      url = `https://github.com/${defaultOwner}/${defaultRepo}/releases/download/${defaultTag}/${filename}`;
    }

    items.push({
      path: targetPath,
      filename,
      url,
      sha256: hashCell.toLowerCase(),
      kind: filename.endsWith(".zip") ? "zip" : "file",
    });
  }

  const required = ["eigen", "opencl", "model.bin.gz", "human.bin.gz"];
  for (const req of required) {
    if (!items.some((item) => item.path === req)) {
      throw Error(`engines/SOURCES.md 缺少必要項目: ${req}`);
    }
  }
  return items;
}

export function extractChangelogSection(markdown, version) {
  const lines = markdown.split(/\r?\n/);
  const escaped = version.replaceAll(".", "\\.");
  const headingPattern = new RegExp(
    `^##\\s+(?:\\[v${escaped}\\]\\([^)]*\\)|v${escaped})(?:\\s|$|·)`,
  );
  const startIndex = lines.findIndex((line) => headingPattern.test(line));
  if (startIndex === -1) {
    throw Error(`CHANGELOG.md 找不到 v${version} 的版本紀錄區段`);
  }
  const bodyLines = [];
  for (let i = startIndex + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break;
    bodyLines.push(lines[i]);
  }
  const body = bodyLines.join("\n").trim();
  if (!body) {
    throw Error(`CHANGELOG.md 中 v${version} 的變更內容為空`);
  }
  return body;
}

export async function sha256File(filePath) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

export function formatSha256File(hashHex, filename) {
  if (!/^[a-f0-9]{64}$/i.test(hashHex)) {
    throw Error(`無效的 SHA-256 雜湊值: ${hashHex}`);
  }
  return `${hashHex.toUpperCase()}  ${filename}\n`;
}

function readPackageLicense(rootDir, pkgName) {
  const pkgDir = join(rootDir, "node_modules", pkgName);
  for (const candidate of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) {
    const p = join(pkgDir, candidate);
    if (existsSync(p) && statSync(p).isFile()) {
      return readFileSync(p, "utf8").trim();
    }
  }
  throw Error(`找不到套件 ${pkgName} 的授權檔 (${pkgDir})`);
}

export function buildThirdPartyNotices(rootDir) {
  const packages = [
    "react",
    "react-dom",
    "zustand",
    "lucide-react",
    "tailwindcss",
  ];
  const sections = packages.map((name) => {
    const text = readPackageLicense(rootDir, name);
    return `=== ${name} ===\n${text}`;
  });
  const katagoLicensePath = join(rootDir, "engines", "LICENSE.txt");
  if (!existsSync(katagoLicensePath)) {
    throw Error(`找不到 KataGo 授權檔: ${katagoLicensePath}`);
  }
  const katagoText = readFileSync(katagoLicensePath, "utf8").trim();
  sections.push(`=== KataGo ===\n${katagoText}`);
  return (
    sections.join("\n\n") +
    "\nSee also LICENSE.electron.txt and LICENSES.chromium.html in the installation directory.\n"
  );
}

export function buildReleaseNotes({
  version,
  changelogSection,
  installerName,
  installerSize,
  sha256Hex,
}) {
  const sizeMb = (installerSize / (1024 * 1024)).toFixed(1);
  return [
    `## iGo v${version} (Windows x64)`,
    "",
    changelogSection.trim(),
    "",
    "### 下載與校驗",
    "",
    `- 安裝檔: \`${installerName}\` (${installerSize.toLocaleString("en-US")} 位元組，約 ${sizeMb} MiB)`,
    `- SHA-256: \`${sha256Hex.toUpperCase()}\``,
    `- 隨附附件: \`${installerName}.sha256\`、\`THIRD-PARTY-NOTICES.txt\``,
    "",
    "> 此安裝檔未加數位簽章，Windows SmartScreen 可能顯示未知發行者提示；安裝前請核對 SHA-256 校驗值。",
    "",
  ].join("\n");
}

export function verifyPublishedRelease({
  release,
  version,
  expectedSize,
  expectedSha256,
  expectDraft = false,
}) {
  const expectedTag = `v${version}`;
  const tagName = release.tag_name ?? release.tagName;
  const isDraft = Boolean(release.draft ?? release.isDraft);
  const isPrerelease = Boolean(release.prerelease ?? release.isPrerelease);

  if (tagName !== expectedTag) {
    throw Error(`Release 標籤不符: 預期 ${expectedTag}，實際 ${tagName}`);
  }
  if (isDraft !== Boolean(expectDraft)) {
    throw Error(
      `Release 草稿狀態不符: 預期 draft=${expectDraft}，實際 ${isDraft}`,
    );
  }
  if (isPrerelease) {
    throw Error("Release 不可標記為 prerelease，否則內建更新器會略過");
  }

  const installerName = installerNameFor(version);
  const requiredNames = [
    installerName,
    `${installerName}.sha256`,
    "THIRD-PARTY-NOTICES.txt",
  ];
  const assets = Array.isArray(release.assets) ? release.assets : [];
  for (const name of requiredNames) {
    if (!assets.some((a) => a.name === name)) {
      throw Error(`GitHub Release 缺少必要附件: ${name}`);
    }
  }

  const installer = assets.find((a) => a.name === installerName);
  if (installer.state && installer.state !== "uploaded") {
    throw Error(`遠端安裝檔狀態異常: ${installer.state}`);
  }
  if (installer.size !== expectedSize) {
    throw Error(`安裝檔大小不符: 預期 ${expectedSize}，遠端 ${installer.size}`);
  }
  if (installer.size < 1 || installer.size > MAX_INSTALLER_BYTES) {
    throw Error(`安裝檔大小超出內建更新器上限 (1 GiB): ${installer.size}`);
  }
  const expectedDigest = `sha256:${expectedSha256.toLowerCase()}`;
  if (installer.digest) {
    if (installer.digest.toLowerCase() !== expectedDigest) {
      throw Error(
        `遠端安裝檔 digest 不符: 預期 ${expectedDigest}，實際 ${installer.digest}`,
      );
    }
  } else if (!expectDraft) {
    throw Error("遠端安裝檔缺少 sha256 digest，內建更新器將無法驗證");
  }
}
