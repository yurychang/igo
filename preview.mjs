// Unpacked Windows preview for local play. The signed installer belongs to phase 6.
import { cpSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
if (process.platform !== "win32")
  throw Error("Build the Windows preview on Windows");
const electronDir = dirname(require("electron"));
const out = "release/iGo";
const app = join(out, "resources/app");
mkdirSync(app, { recursive: true });
cpSync(electronDir, out, {
  recursive: true,
  filter: (src) =>
    !["electron.exe", "default_app.asar"].includes(src.split(/[\\/]/).pop()),
});
cpSync(join(electronDir, "electron.exe"), join(out, "iGo.exe"));
cpSync("dist", join(app, "dist"), { recursive: true });
mkdirSync(join(app, "build"), { recursive: true });
cpSync("build/icon.png", join(app, "build/icon.png"));
cpSync("dist-electron/main.js", join(app, "dist-electron/main.js"));
const { main, type, version, name } = JSON.parse(
  readFileSync("package.json", "utf8"),
);
writeFileSync(
  join(app, "package.json"),
  JSON.stringify({ main, type, version, name, productName: "iGo 圍棋" }),
);
console.log("Windows " + process.arch + " preview: " + join(out, "iGo.exe"));
cpSync("preload.cjs", join(app, "preload.cjs"));
cpSync("dist-electron/engine.js", join(app, "dist-electron/engine.js"));
cpSync("dist-electron/foxwq.js", join(app, "dist-electron/foxwq.js"));
cpSync("engines", join(app, "engines"), { recursive: true });
cpSync("dist-electron/analyzer.js", join(app, "dist-electron/analyzer.js"));
cpSync("dist-electron/archive.js", join(app, "dist-electron/archive.js"));

cpSync("dist-electron/updates.js", join(app, "dist-electron/updates.js"));
