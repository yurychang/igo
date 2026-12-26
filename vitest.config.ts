import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // CI 共享低核心虛擬機上避免 analysis.test.ts 與 engine.test.ts 同時啟動多支 KataGo 互搶 CPU
    fileParallelism: !process.env.CI,
  },
});
