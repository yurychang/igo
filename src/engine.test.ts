import { test, expect } from "vitest";
import { KataGo, engineFile, gpuBackend } from "../engine";
import { start, play } from "./game";
import { requestFor, reply, defaultAI } from "./ai";
import { dirname, resolve } from "node:path";
const hasEngines = ["win32", "darwin"].includes(process.platform);
test.runIf(hasEngines)(
  "實際 CPU 進程可切換棋盤、處理讓子，並拒絕失效模型",
  async () => {
    const engine = new KataGo(resolve("engines"), process.cwd());
    const opt = {
      ...defaultAI,
      backend: "cpu" as const,
      rank: "",
      visits: 2,
      seconds: 1,
    };
    try {
      for (const g of [start(9, "日本", 2), play(start(13), 0)]) {
        const result = await engine.generate(requestFor(g, 0.5), opt);
        expect(result.backend).toBe("CPU");
        expect(result.version).toMatch(/\d+\.\d+/);
        expect(result.model).toBe("model.bin.gz");
        expect(play(g, reply(result.move, g.size)).moves).toBe(g.moves + 1);
      }
      await expect(
        engine.generate(requestFor(start(19), 7.5), opt, {
          model: resolve("missing.bin.gz"),
        }),
      ).rejects.toThrow(/模型/);
    } finally {
      engine.stop();
    }
  },
  40000,
);
test.runIf(hasEngines)(
  "取消舊請求後可以在同一局面重新啟動人類棋風對弈",
  async () => {
    const engine = new KataGo(resolve("engines"), process.cwd());
    const opt = {
      ...defaultAI,
      backend: "cpu" as const,
      visits: 4,
      seconds: 1,
    };
    const g = start(9);
    try {
      const stale = engine.generate(requestFor(g, 7.5), opt);
      engine.cancel();
      await expect(stale).rejects.toThrow("取消");
      const result = await engine.generate(requestFor(g, 7.5), opt);
      expect(play(g, reply(result.move, 9)).moves).toBe(1);
    } finally {
      engine.stop();
    }
  },
  40000,
);
import { Analyzer } from "../analyzer";
import { queryFor } from "./analysis";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
test.runIf(hasEngines)(
  "開局沿用已預熱的對弈程序，重複預熱和換色不會重新載入",
  async () => {
    // 用內建 CPU 執行檔驗證 GTP 程序生命週期，讓無 GPU 的 CI 也能執行。
    const dir = mkdtempSync(resolve("test-results-warm-"));
    const notices: string[] = [];
    const engine = new KataGo(dir, dir, (state) => notices.push(state));
    try {
      cpSync(resolve("engines/eigen"), dirname(engineFile(dir, "gpu")), {
        recursive: true,
      });
      cpSync(resolve("engines/igo.cfg"), resolve(dir, "igo.cfg"));
      const paths = { model: resolve("engines/model.bin.gz") };
      const settings = { ...defaultAI, rank: "", visits: 2 };
      engine.warm(settings, paths);
      engine.warm(settings, paths);
      await expect.poll(() => notices.at(-1), { timeout: 25000 }).toBe("ready");
      const result = await engine.generate(
        requestFor(start(9), 7.5),
        { ...settings, color: 1 },
        paths,
      );
      expect(result.backend).toBe(gpuBackend);
      expect(notices).toEqual(["init", "ready"]);
    } finally {
      engine.stop();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  },
  40000,
);
test.runIf(hasEngines).each(["auto", "gpu"] as const)(
  "%s在缺少 GPU 引擎時改用 CPU 完成應手及分析",
  async (backend) => {
    const dir = mkdtempSync(resolve("test-results-gtp-"));
    const engine = new KataGo(dir, dir);
    try {
      cpSync(resolve("engines/eigen"), resolve(dir, "eigen"), {
        recursive: true,
      });
      cpSync(resolve("engines/igo.cfg"), resolve(dir, "igo.cfg"));
      cpSync(resolve("engines/analysis.cfg"), resolve(dir, "analysis.cfg"));
      const game = start(9);
      const result = await engine.generate(
        requestFor(game, 7.5),
        { ...defaultAI, backend, rank: "", visits: 2 },
        { model: resolve("engines/model.bin.gz") },
      );
      expect(result.backend).toBe("CPU");
      expect(result.note).toContain("GPU 無法使用");
      const analyzer = new Analyzer(dir, dir);
      try {
        const status = await new Promise<string>((resolveStatus, reject) => {
          let latest = "";
          analyzer.start(
            {
              id: "fallback",
              backend,
              query: queryFor(game, 7.5),
              limit: 5,
              samples: [],
            },
            { model: resolve("engines/model.bin.gz") },
            (e) => {
              if (e.error) reject(Error(e.error));
              if (e.status) latest = e.status;
              if (e.data && !e.data.isDuringSearch) resolveStatus(latest);
            },
          );
        });
        expect(status).toContain("CPU · GPU 不可用");
      } finally {
        analyzer.close();
      }
      expect(play(game, reply(result.move, 9)).moves).toBe(1);
    } finally {
      engine.stop();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  },
  40000,
);
