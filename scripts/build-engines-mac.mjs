import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMacEngineSources, sha256File } from "./release-lib.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WORK_DIR = join(REPO_ROOT, ".tools", "macos-engines");
// KataGo 的 Metal 後端固定以 macOS 13 為最低版本，相依程式庫需一致
const DEPLOYMENT_TARGET = "13.0";

function run(file, args, options = {}) {
  execFileSync(file, args, { stdio: "inherit", ...options });
}

function engineWorks(exe) {
  try {
    execFileSync(exe, ["version"], { stdio: "ignore", timeout: 60_000 });
    return true;
  } catch {
    return false;
  }
}

// Node 的 fetch 固定送出 Sec-Fetch-Mode: cors，GitLab 會以 406 拒絕，因此改用 curl
async function download(url, dest, expected) {
  const partial = `${dest}.part`;
  run("/usr/bin/curl", [
    ...["--fail", "--location", "--silent", "--show-error"],
    ...["--proto", "=https", "--retry", "3"],
    ...["--connect-timeout", "30", "--max-time", "600"],
    ...["--output", partial, url],
  ]);
  const actual = await sha256File(partial);
  if (actual !== expected) {
    rmSync(partial);
    throw Error(`SHA-256 不符 (${url}): 預期 ${expected}，實際 ${actual}`);
  }
  renameSync(partial, dest);
}

// 原始碼依雜湊分目錄，更新 SOURCES.md 後不會沿用舊的建置結果
async function unpack(name, { url, sha256 }) {
  const dir = join(WORK_DIR, `${name}-${sha256.slice(0, 12)}`);
  const src = join(dir, "src");
  if (existsSync(src)) return { dir, src };
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, basename(url));
  if (!existsSync(archive) || (await sha256File(archive)) !== sha256) {
    console.log(`下載 ${name} <- ${url}`);
    await download(url, archive, sha256);
  }
  const partial = join(dir, "src.part");
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial);
  run("/usr/bin/tar", [
    "-xf",
    archive,
    "-C",
    partial,
    ...(name === "ninja" ? [] : ["--strip-components", "1"]),
  ]);
  renameSync(partial, src);
  return { dir, src };
}

function install(build, dest, licenses) {
  const partial = `${dest}.part`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(join(partial, "licenses"), { recursive: true });
  const exe = join(partial, "katago");
  cpSync(join(build, "katago"), exe);
  run("/usr/bin/strip", ["-x", exe]);
  run("/usr/bin/codesign", ["--force", "--sign", "-", exe]);
  for (const [name, file] of licenses)
    cpSync(file, join(partial, "licenses", `${name}.txt`));

  const linked = execFileSync("/usr/bin/otool", ["-L", exe], {
    encoding: "utf8",
  })
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(" ")[0])
    .filter((lib) => lib && !/^\/(usr\/lib|System\/Library)\//.test(lib));
  if (linked.length) throw Error(`引擎依賴非系統程式庫: ${linked.join(", ")}`);
  if (!engineWorks(exe)) throw Error(`建置後的引擎無法執行: ${exe}`);
  rmSync(dest, { recursive: true, force: true });
  renameSync(partial, dest);
}

export async function buildMacEngines({ root, force = false }) {
  const targets = ["eigen", "metal"].filter(
    (name) => force || !engineWorks(join(root, name, "katago")),
  );
  if (!targets.length) {
    console.log("略過 eigen/ 與 metal/ (已存在可執行的 katago)");
    return;
  }
  if (process.arch !== "arm64")
    throw Error("macOS 引擎目前只支援 Apple 晶片 (arm64)");
  try {
    execFileSync("/usr/bin/xcrun", ["--find", "swiftc"], { stdio: "ignore" });
  } catch {
    throw Error(
      "需要 Xcode Command Line Tools，請先執行 xcode-select --install",
    );
  }

  const sources = parseMacEngineSources(
    readFileSync(join(root, "SOURCES.md"), "utf8"),
  );
  const names = ["katago", "cmake", "ninja"];
  if (targets.includes("eigen")) names.push("eigen");
  if (targets.includes("metal")) names.push("abseil", "protobuf", "pkgconf");
  const entries = await Promise.all(
    names.map(async (name) => [name, await unpack(name, sources[name])]),
  );
  const at = Object.fromEntries(entries);

  const cmake = join(at.cmake.src, "CMake.app/Contents/bin/cmake");
  const jobs = String(Math.max(1, availableParallelism() - 2));
  // 避免連結到 Homebrew 等使用者自行安裝的程式庫
  const env = { ...process.env, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" };
  for (const name of [
    "CPATH",
    "LIBRARY_PATH",
    "CFLAGS",
    "CXXFLAGS",
    "LDFLAGS",
    "PKG_CONFIG_PATH",
  ])
    delete env[name];
  const build = (src, dir, args, goal = []) => {
    run(
      cmake,
      [
        "-S",
        src,
        "-B",
        dir,
        "-G",
        "Ninja",
        `-DCMAKE_MAKE_PROGRAM=${join(at.ninja.src, "ninja")}`,
        "-DCMAKE_BUILD_TYPE=Release",
        `-DCMAKE_OSX_DEPLOYMENT_TARGET=${DEPLOYMENT_TARGET}`,
        "-DCMAKE_OSX_ARCHITECTURES=arm64",
        "-DCMAKE_IGNORE_PREFIX_PATH=/opt/homebrew;/usr/local;/opt/local",
        "-Wno-dev",
        ...args,
      ],
      { env },
    );
    run(cmake, ["--build", dir, "--parallel", jobs, ...goal], { env });
  };
  const katago = join(at.katago.src, "cpp");

  if (targets.includes("eigen")) {
    console.log("=== 建置 KataGo CPU (Eigen) ===");
    const dir = join(
      at.katago.dir,
      `eigen-${sources.eigen.sha256.slice(0, 12)}`,
    );
    build(katago, dir, [
      "-DUSE_BACKEND=EIGEN",
      "-DNO_GIT_REVISION=1",
      `-DEIGEN3_INCLUDE_DIRS=${at.eigen.src}`,
    ]);
    install(dir, join(root, "eigen"), [
      ["KataGo", join(at.katago.src, "LICENSE")],
      ["Eigen-MPL2", join(at.eigen.src, "COPYING.MPL2")],
    ]);
  }

  if (targets.includes("metal")) {
    console.log("=== 建置 KataGo GPU (Metal) ===");
    const id = ["abseil", "protobuf"]
      .map((name) => sources[name].sha256.slice(0, 12))
      .join("-");
    const prefix = join(WORK_DIR, `deps-${id}`);
    const shared = [
      `-DCMAKE_INSTALL_PREFIX=${prefix}`,
      `-DCMAKE_PREFIX_PATH=${prefix}`,
      "-DBUILD_SHARED_LIBS=OFF",
      "-DCMAKE_CXX_STANDARD=17",
      "-DCMAKE_POSITION_INDEPENDENT_CODE=ON",
    ];
    build(
      at.abseil.src,
      join(at.abseil.dir, "build"),
      [...shared, "-DABSL_PROPAGATE_CXX_STD=ON", "-DABSL_BUILD_TESTING=OFF"],
      ["--target", "install"],
    );
    build(
      at.protobuf.src,
      join(at.protobuf.dir, "build"),
      [
        ...shared,
        "-Dprotobuf_BUILD_TESTS=OFF",
        "-Dprotobuf_BUILD_LIBUPB=OFF",
        "-Dprotobuf_ABSL_PROVIDER=package",
        "-Dprotobuf_LOCAL_DEPENDENCIES_ONLY=ON",
      ],
      ["--target", "install"],
    );
    const pkgconf = join(at.pkgconf.dir, "build", "pkgconf");
    if (!existsSync(pkgconf)) {
      const dir = dirname(pkgconf);
      mkdirSync(dir, { recursive: true });
      run(join(at.pkgconf.src, "configure"), ["--disable-shared"], {
        cwd: dir,
        env,
      });
      run("/usr/bin/make", ["-j", jobs], { cwd: dir, env });
    }
    env.PKG_CONFIG_LIBDIR = join(prefix, "lib", "pkgconfig");
    const dir = join(at.katago.dir, `metal-${id}`);
    build(katago, dir, [
      "-DUSE_BACKEND=METAL",
      "-DNO_GIT_REVISION=1",
      `-DCMAKE_PREFIX_PATH=${prefix}`,
      `-DPKG_CONFIG_EXECUTABLE=${pkgconf}`,
    ]);
    install(dir, join(root, "metal"), [
      ["KataGo", join(at.katago.src, "LICENSE")],
      ["katagocoreml", join(katago, "external/katagocoreml/LICENSE")],
      ["katagocoreml-NOTICE", join(katago, "external/katagocoreml/NOTICE")],
      ["abseil", join(at.abseil.src, "LICENSE")],
      ["protobuf", join(at.protobuf.src, "LICENSE")],
    ]);
  }
  console.log(`已建置並驗證 ${targets.join("、")}`);
}
