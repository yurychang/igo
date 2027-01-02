import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] ?? "engines";
const mac = process.platform === "darwin";
for (const file of [
  ...(mac
    ? ["eigen/katago", "metal/katago"]
    : ["eigen/katago.exe", "opencl/katago.exe"]),
  "analysis.cfg",
  "igo.cfg",
  "LICENSE.txt",
]) {
  if (!statSync(join(root, file)).size) throw Error("缺少 KataGo 資源 " + file);
}
const sources = readFileSync(join(root, "SOURCES.md"), "utf8");
for (const name of ["human.bin.gz", "model.bin.gz"]) {
  const expected = sources
    .split("\n")
    .find((row) => row.startsWith("| " + name + " |"))
    ?.match(/[a-f0-9]{64}/)?.[0];
  const hash = createHash("sha256");
  for await (const data of createReadStream(join(root, name)))
    hash.update(data);
  if (hash.digest("hex") !== expected) throw Error("模型驗證失敗 " + name);
  console.log("已驗證 " + name);
}
