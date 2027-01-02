import { test, expect, _electron, type Locator } from "@playwright/test";

const mac = process.platform === "darwin";
const gpuName = mac ? "Metal" : "OpenCL";

async function expectStableWidth(panel: Locator) {
  const [hidden, visible] = await panel.evaluate((el) => {
    const previous = el.style.overflowY;
    el.style.overflowY = "hidden";
    const width = el.clientWidth;
    el.style.overflowY = "scroll";
    const withScrollbar = el.clientWidth;
    el.style.overflowY = previous;
    return [width, withScrollbar];
  });
  expect(visible).toBe(hidden);
}
test("桌面雙人棋局可以落子、悔棋、虛手、恢復及開新局", async ({}, info) => {
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    // 對局資訊與 AI 分析同頁，沒有分頁與行棋紀錄
    await expect(w.getByRole("tab")).toHaveCount(0);
    await expect(w.getByLabel("對局資訊")).toBeVisible();
    // 對局中停用 AI 分析
    for (const name of ["AI 分析"])
      await expect(w.getByRole("button", { name, exact: true })).toHaveCount(0);
    await expect(w.getByText("行棋紀錄")).toHaveCount(0);
    const board = w.locator("canvas");
    await expect(board).toBeVisible({ timeout: 4000 });
    const side = (await board.boundingBox())!.width;
    const click = (x: number, y: number) =>
      board.click({ position: { x: (side * x) / 20, y: (side * y) / 20 } });
    const action = (name: string) =>
      w.getByRole("button", { name, exact: true }).click();
    await click(4, 4);
    await click(16, 16);
    await expect(w.locator("footer")).toContainText("第 2 手");
    await w.screenshot({ path: info.outputPath("board.png") });
    await action("悔棋");
    await expect(w.locator("footer")).toContainText("第 1 手");
    await action("虛手");
    await action("虛手");
    await action("恢復對弈");
    await action("新對局");
    await action("9 路");
    await action("開始對弈");
    await expect(w.getByText("9 × 9", { exact: true })).toBeVisible();
    await click(4, 2);
    await click(2, 2);
    await click(2, 4);
    await expect(w.locator(".player").first()).toContainText("提子 1");
    await click(2, 2);
    await expect(w.getByRole("alert")).toContainText("禁止自殺");
    await action("悔棋");
    await expect(w.locator(".player").first()).toContainText("提子 0");
    await action("認輸");
    await action("確認認輸");
    await expect(w.getByText("白勝（黑認輸）").first()).toBeVisible();
  } finally {
    await app.close();
  }
});
import { readFile, writeFile } from "node:fs/promises";
test("研究分支、存檔、重開及返回實戰", async ({}, info) => {
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const path = info.outputPath("雙人.sgf");
    await app.evaluate(({ dialog }, path) => {
      Object.assign(dialog, {
        showSaveDialog: async () => ({ filePath: path, canceled: false }),
        showOpenDialog: async () => ({ filePaths: [path], canceled: false }),
        showMessageBoxSync: () => 1,
      });
    }, path);
    const w = await app.firstWindow();
    const action = (name: string) =>
      w.getByRole("button", { name, exact: true }).click({ timeout: 2500 });
    const board = w.locator("canvas");
    async function click(x: number, y: number) {
      const side = (await board.boundingBox())!.width;
      await board.click({
        position: { x: (x * side) / 20, y: (y * side) / 20 },
      });
    }
    await click(4, 4);
    await expect(
      w.getByRole("button", { name: "研究模式", exact: true }),
    ).toBeDisabled();
    await action("認輸");
    await action("確認認輸");
    await expect(w.getByRole("tab", { name: "AI 分析" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await click(16, 16);
    await action("上一手");
    await click(10, 10);
    await w.getByLabel("節點註解").fill("中央變化");
    // 退回到分岔前再前進會沿剛走的分支走，點回主線後才恢復走主線
    await action("首手");
    await action("下一手");
    await action("下一手");
    await expect(w.getByLabel("節點註解")).toHaveValue("中央變化");
    await action("第 2 手 白 Q4");
    await action("上一手");
    await action("下一手");
    await expect(w.getByLabel("節點註解")).toHaveValue("");
    await action("第 2 手 白 K10");
    await expect(w.getByLabel("節點註解")).toHaveValue("中央變化");
    await action("三角形");
    await click(4, 4);
    await w.screenshot({ path: info.outputPath("study.png") });
    await w.getByTitle("旋轉棋盤").click();
    await w.getByTitle("鏡射棋盤").click();
    await action("方形");
    await click(6, 5);
    await action("棋譜資訊");
    await w.getByLabel("黑棋姓名").fill("黑棋測試");
    await action("關閉");
    await action("另存新檔");
    await expect
      .poll(async () => readFile(path, "utf8").catch(() => ""))
      .toContain("TR[dd]");
    const saved = await readFile(path, "utf8");
    expect(saved).toContain("中央變化");
    expect(saved).toContain("SQ[ef]");
    expect(saved).toContain("PB[黑棋測試]");
    await action("返回實戰");
    await expect(w.locator("footer")).toContainText("第 1 手");
    await action("開啟棋譜");
    await w.getByLabel("跳至手數").fill("1");
    await w.getByLabel("跳至手數").press("Enter");
    await expect(
      w.locator("footer").getByText("第 1 手", { exact: true }),
    ).toBeVisible();
    await action("末手");
    await expect(
      w.locator("footer").getByText("第 2 手", { exact: true }),
    ).toBeVisible();
    await action("上一手");
    await action("下一手");
    await w.getByLabel("節點註解").fill("主線");
    await action("儲存棋譜");
    await expect.poll(() => readFile(path, "utf8")).toContain("主線");
    await writeFile(path, "(;SZ[9];B[zz])", "utf8");
    await action("開啟棋譜");
    await expect(w.getByRole("alert")).toContainText("座標");
    await expect(w.getByLabel("節點註解")).toHaveValue("主線");
    await action("儲存棋譜");
    await expect(w.getByRole("alert")).toContainText("原檔已變更");
    expect(await readFile(path, "utf8")).toBe("(;SZ[9];B[zz])");
  } finally {
    await app.close();
  }
});
test("開啟程式就啟動 GPU，切換 CPU 後重開不再初始化", async ({}, info) => {
  const options = {
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  };
  const app = await _electron.launch(options);
  try {
    const w = await app.firstWindow();
    await expect(w.locator(".gpu-toast")).toContainText("GPU");
    await w.getByTitle("棋盤設定").click();
    await w.getByLabel("全域運算引擎").selectOption("cpu");
    await w.getByRole("button", { name: "關閉", exact: true }).click();
  } finally {
    await app.close();
  }
  const reopened = await _electron.launch(options);
  try {
    const w = await reopened.firstWindow();
    await w.getByTitle("棋盤設定").click();
    await expect(w.getByLabel("全域運算引擎")).toHaveValue("cpu");
    await expect(w.locator(".gpu-toast")).toHaveCount(0);
  } finally {
    await reopened.close();
  }
});
test("KataGo 實戰、悔棋、暫停研究、換色與新局取消", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    const action = (name: string) =>
      w.getByRole("button", { name, exact: true }).click({ timeout: 3500 });
    const board = w.locator("canvas");
    await action("新對局");
    await action("AI 對弈");
    await action("9 路");
    await w.getByLabel("運算方式").selectOption("cpu");
    await action("開始對弈");
    await board.click();
    await action("悔棋");
    await expect(w.locator("footer")).toContainText("第 0 手");
    await board.click();
    await expect(
      w.getByRole("button", { name: "研究模式", exact: true }),
    ).toBeDisabled();
    await expect(
      w.locator("footer").getByText("第 2 手", { exact: true }),
    ).toBeVisible({
      timeout: 40000,
    });
    await w.screenshot({ path: info.outputPath("ai.png") });
    await action("棋譜庫");
    const badge = w.locator(".aiBadge").first();
    await expect(badge).toHaveText("5 級");
    await expect(badge).toHaveAttribute("aria-expanded", "false");
    await badge.click();
    const details = w.locator(".aiDetails");
    await expect(details).toContainText("白棋 AI 設定");
    await expect(details).toContainText("model.bin.gz");
    await expect(details).not.toContainText("未記錄");
    await w
      .locator("dialog")
      .screenshot({ path: info.outputPath("library-ai.png") });
    // 整張卡片都能收合與展開詳情
    const card = w.locator(".entry.expandable").first();
    await expect(card).toHaveCSS("cursor", "pointer");
    await card.locator("p").first().click();
    await expect(details).toHaveCount(0);
    await card.locator("p").first().click();
    await expect(details).toBeVisible();
    await badge.click();
    await expect(details).toHaveCount(0);
    await w.keyboard.press("Escape");
    await action("AI 設定");
    await w.getByLabel("棋力設定").selectOption("1d");
    await action("套用並重新啟動");
    await action("棋譜庫");
    await expect(badge).toHaveText("5 級 → 1 段");
    await badge.click();
    await expect(details).toContainText("第 3 手起");
    await w.keyboard.press("Escape");
    await action("悔棋");
    await expect(
      w.locator("footer").getByText("第 0 手", { exact: true }),
    ).toBeVisible();
    await action("新對局");
    await action("我執白");
    await w.getByLabel("棋力設定").selectOption("");
    await w.getByLabel("搜尋次數").fill("5");
    await action("開始對弈");
    await expect(
      w.locator("footer").getByText("第 1 手", { exact: true }),
    ).toBeVisible({
      timeout: 30000,
    });
    await action("棋譜庫");
    await expect(badge).toHaveText("進階搜尋");
    await badge.click();
    await expect(details).toContainText("黑棋 AI 設定");
    await expect(details).toContainText("5 次");
    await w.keyboard.press("Escape");
    await action("虛手");
    await action("新對局");
    await action("雙人對弈");
    await action("開始對弈");
    await expect(
      w.locator("footer").getByText("第 0 手", { exact: true }),
    ).toBeVisible();
    await board.click();
    await expect(
      w.locator("footer").getByText("第 1 手", { exact: true }),
    ).toBeVisible();
  } finally {
    await app.close();
  }
});
test("找不到自訂引擎時保留棋局並切換 CPU", async ({}, info) => {
  test.setTimeout(60000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    const action = (name: string) =>
      w.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
    await action("新對局");
    await action("AI 對弈");
    await w.getByLabel("運算方式").selectOption("custom");
    await w.getByLabel("棋力設定").selectOption("");
    await w.getByLabel("搜尋次數").fill("2");
    await action("開始對弈");
    await w.locator("canvas").click();
    await expect(w.getByRole("alert")).toContainText("找不到");
    await action("重新啟動");
    await expect(w.getByRole("alert")).toContainText("找不到");
    await action("切換 CPU");
    await expect(
      w.locator("footer").getByText("第 2 手", { exact: true }),
    ).toBeVisible({
      timeout: 30000,
    });
  } finally {
    await app.close();
  }
});
test("即時分析、建議落點、勝率歷史、地盤與試下不影響實戰", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }) => {
      Object.assign(dialog, { showMessageBoxSync: () => 1 });
    });
    const w = await app.firstWindow();
    const button = (name: string) =>
      w.getByRole("button", { name, exact: true });
    const click = (name: string) => button(name).click({ timeout: 3500 });
    const board = w.locator("canvas");
    await board.click();
    // 對局中不能用 AI 分析，也不能切進研究模式；認輸後自動進入
    await expect(button("AI 分析")).toHaveCount(0);
    await expect(button("研究模式")).toBeDisabled();
    await click("認輸");
    await click("確認認輸");
    await expect(button("返回實戰")).toBeVisible();
    await click("AI 分析");
    await click("分析設定");
    await w.getByLabel("分析引擎").selectOption("cpu");
    await w.getByLabel("搜尋精度").selectOption("100");
    await click("目差");
    await click("分析設定");
    await expect(w.locator(".odds")).toContainText("%", { timeout: 35000 });
    await expect(w.locator(".analyzing-icon")).toHaveCount(0, {
      timeout: 35000,
    });
    await expect(w.locator(".trend polyline").first()).toHaveAttribute(
      "points",
      /\d \d/,
      { timeout: 15000 },
    );
    await click("形勢判斷");
    await expect(button("形勢判斷")).toHaveAttribute("aria-pressed", "true");
    await w.screenshot({ path: info.outputPath("analysis.png") });
    await click("AI 分析");
    await expect(
      w.locator("footer").getByText("第 1 手", { exact: true }),
    ).toBeVisible();
    // 記下引擎回傳的首選，之後點它
    await w.evaluate(() => {
      window.analysis.subscribe((event) => {
        if (event.data && event.sample === undefined)
          (window as any).best = event.data.moveInfos[0]?.move;
      });
    });
    // 調高搜尋上限讓目前局面重新分析，才收得到首選
    const bestMove = async (visits: string) => {
      await w.evaluate(() => ((window as any).best = undefined));
      await click("分析設定");
      await w.getByLabel("搜尋精度").selectOption("custom");
      await w.getByLabel("搜尋次數上限").fill(visits);
      await click("分析設定");
      await expect
        .poll(() => w.evaluate(() => (window as any).best), { timeout: 35000 })
        .toBeTruthy();
      await expect(w.locator(".analyzing-icon")).toHaveCount(0, {
        timeout: 35000,
      });
      return w.evaluate(() => (window as any).best as string);
    };
    await click("AI 分析");
    // CI 只有 CPU，搜尋次數要小到能在時限內跑完
    let best = await bestMove("150");
    // 研究模式中點擊建議落點，直接擺出後續建議變化，不影響實戰
    const clickHint = async () => {
      const coord = best.match(/^([A-HJ-T])(\d+)$/);
      expect(coord).not.toBeNull();
      const letters = "ABCDEFGHJKLMNOPQRST";
      const col = letters.indexOf(coord![1]) + 1;
      const row = 20 - Number(coord![2]);
      const side = (await board.boundingBox())!.width;
      await board.click({
        position: { x: (col * side) / 20, y: (row * side) / 20 },
      });
    };
    await clickHint();
    await expect(button("返回實戰")).toBeVisible();
    await expect(w.locator("footer")).toContainText(/第 ([2-9]|\d\d+) 手/);
    const branchMove = Number(
      (await w.locator("footer").innerText()).match(/第 (\d+) 手/)![1],
    );
    await w.screenshot({ path: info.outputPath("suggested-branch.png") });
    // 退回到分岔前再前進會沿建議分支走
    for (let i = 0; i < branchMove; i++) await w.keyboard.press("ArrowLeft");
    await expect(w.locator("footer")).toContainText("第 0 手");
    for (let i = 0; i < branchMove; i++) await w.keyboard.press("ArrowRight");
    await expect(w.locator("footer")).toContainText("第 " + branchMove + " 手");
    // 再次點選建議落點，前一次編號清除並重新從 1 起算
    best = await bestMove("200");
    await clickHint();
    await expect(w.locator("footer")).not.toContainText(
      "第 " + branchMove + " 手",
    );
    await w.screenshot({ path: info.outputPath("suggested-branch-2.png") });
    await click("返回實戰");
    await expect(
      w.locator("footer").getByText("第 1 手", { exact: true }),
    ).toBeVisible();
  } finally {
    await app.close();
  }
});
import { resolve } from "node:path";
test("棋譜樹右鍵拖曳可同時捲動兩軸並保留選取節點", async ({}, info) => {
  const path = info.outputPath("tree.sgf");
  const branches = Array.from(
    { length: 24 },
    (_, i) =>
      "(;B[" +
      String.fromCharCode(97 + (i % 19), 97 + Math.floor(i / 19)) +
      "])",
  );
  await writeFile(
    path,
    "(;SZ[19]" + ";B[];W[]".repeat(15) + branches.join("") + ")",
  );
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }, file) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ filePaths: [file], canceled: false }),
      });
    }, path);
    const w = await app.firstWindow();
    await w.getByRole("button", { name: "開啟棋譜", exact: true }).click();
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    const tree = w.locator(".tree");
    await expectStableWidth(w.locator(".research"));
    await expectStableWidth(tree);
    const current = tree.locator('[aria-current="true"]');
    const selected = await current.getAttribute("aria-label");
    const left = await tree.evaluate((el) => el.scrollLeft);
    await current.hover();
    await w.mouse.down({ button: "right" });
    const box = (await tree.boundingBox())!;
    await w.mouse.move(box.x + box.width + 60, box.y - 60, { steps: 4 });
    await w.mouse.up({ button: "right" });
    expect(await tree.evaluate((el) => el.scrollLeft)).toBeLessThan(left);
    expect(await tree.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(current).toHaveAttribute("aria-label", selected!);
  } finally {
    await app.close();
  }
});
test("SGF 分支即時分析可跳轉、持續搜尋及切換自訂上限", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }, path) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ filePaths: [path], canceled: false }),
      });
    }, resolve("example.sgf"));
    const w = await app.firstWindow();
    const click = (name: string) =>
      w.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
    await click("開啟棋譜");
    // 開啟後預設在 AI 分析分頁，切到棋譜樹確認停在最後一手
    await expect(w.getByRole("tab", { name: "AI 分析" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    const footer = w.locator("footer");
    await expect(footer).toContainText(/第 [1-9]\d* 手/);
    const last = (await footer.innerText()).match(/第 (\d+) 手/)![1];
    await expect(
      w.getByRole("button", { name: "末手", exact: true }),
    ).toBeDisabled();
    const articleBox = (await w.locator("article").boundingBox())!;
    await w.mouse.move(articleBox.x + 8, articleBox.y + articleBox.height / 2);
    await w.mouse.wheel(0, -100);
    await expect(footer).toContainText("第 " + (+last - 1) + " 手");
    await w.mouse.wheel(0, 100);
    await expect(footer).toContainText("第 " + last + " 手");
    // 設定對調後，往下滾是上一手
    const swap = async () => {
      await click("棋盤設定");
      await w.getByLabel("滾輪向上為下一手").click();
      await click("關閉");
      await w.mouse.move(
        articleBox.x + 8,
        articleBox.y + articleBox.height / 2,
      );
    };
    await swap();
    await w.mouse.wheel(0, 100);
    await expect(footer).toContainText("第 " + (+last - 1) + " 手");
    await w.mouse.wheel(0, -100);
    await expect(footer).toContainText("第 " + last + " 手");
    await swap();
    await w.getByRole("tab", { name: "AI 分析" }).click();
    // 面板不顯示棋譜下一手文字提示（僅於棋盤顯示）
    await expect(w.getByText(/棋譜下一手/)).toHaveCount(0);
    await w.keyboard.press("ArrowLeft");
    await expect(w.getByText(/棋譜下一手/)).toHaveCount(0);
    await w.screenshot({ path: info.outputPath("next-move.png") });
    await w.keyboard.press("ArrowRight");
    await click("AI 分析");
    await click("分析設定");
    await w.getByLabel("分析引擎").selectOption("cpu");
    await w.getByLabel("搜尋精度").selectOption("0");
    await click("分析設定");
    await expect(w.locator(".trend polyline").first()).toHaveAttribute(
      "points",
      /^(\S+ ){6}\S+$/,
      { timeout: process.env.CI ? 70000 : 40000 },
    );
    await click("形勢判斷");
    await w.screenshot({ path: info.outputPath("curve.png") });
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await click("第 4 手 白 C3");
    await w.getByRole("tab", { name: "AI 分析" }).click();
    await click("分析設定");
    await w.getByLabel("搜尋精度").selectOption("custom");
    await w.getByLabel("搜尋次數上限").fill("20");
    await click("分析設定");
    await expect(w.locator(".odds")).toContainText("%", { timeout: 25000 });
    await expect(w.locator(".analyzing-icon")).toHaveCount(0, {
      timeout: 25000,
    });
    await expect(w.locator(".trend .line").first()).toContainText("第 4 手");
    // 離開再回到分析過的局面，直接使用保留的結果（無分析中圖示）
    await w.keyboard.press("ArrowLeft");
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await click("第 4 手 白 C3");
    await w.getByRole("tab", { name: "AI 分析" }).click();
    await expect(w.locator(".analyzing-icon")).toHaveCount(0);
    await expect(w.locator(".odds")).toContainText("%");
    await click("AI 分析");
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await expect(w.getByLabel("節點註解")).toHaveValue(/小目/);
  } finally {
    await app.close();
  }
});
test("試下後按結束試下回到原棋譜", async ({}, info) => {
  const path = info.outputPath("trial.sgf");
  await writeFile(path, "(;SZ[9]KM[7];B[ee])");
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }, file) => {
      Object.assign(dialog, {
        // 試下內容未匯出，關閉時直接放棄變更
        showMessageBoxSync: () => 1,
        showOpenDialog: async () => ({ filePaths: [file], canceled: false }),
      });
    }, path);
    const w = await app.firstWindow();
    const button = (name: string) =>
      w.getByRole("button", { name, exact: true });
    await button("開啟棋譜").click();
    const footer = w.locator("footer");
    await expect(footer).toContainText("第 1 手");
    await expect(button("結束試下")).toHaveCount(0);
    await w.keyboard.press("ArrowLeft");
    const board = w.locator("canvas");
    const side = (await board.boundingBox())!.width;
    // 在原棋譜以外的點連下兩手
    await board.click({ position: { x: side * 0.3, y: side * 0.3 } });
    await board.click({ position: { x: side * 0.7, y: side * 0.7 } });
    await expect(footer).toContainText("第 2 手");
    await w.screenshot({ path: info.outputPath("trial.png") });
    await button("結束試下").click();
    await expect(footer).toContainText("第 0 手");
    await expect(button("結束試下")).toHaveCount(0);
    // 前進沿原棋譜走，不回到試下分支
    await w.keyboard.press("ArrowRight");
    await expect(footer).toContainText("第 1 手");
    await expect(button("結束試下")).toHaveCount(0);
  } finally {
    await app.close();
  }
});
test("全局復盤與快取、計分確認、棋譜庫重啟續弈與超時", async ({}, info) => {
  test.setTimeout(120000);
  const launch = () =>
    _electron.launch({
      executablePath: process.env.IGO_EXE,
      args: [
        ...(process.env.IGO_EXE ? [] : ["."]),
        "--user-data-dir=" + info.outputPath("profile"),
      ],
    });
  let app = await launch();
  try {
    let w = await app.firstWindow();
    const click = (name: string) =>
      w
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 5000 });
    await click("新對局");
    await click("9 路");
    await w.getByLabel("黑棋姓名").fill("秋山", { timeout: 3000 });
    await click("開始對弈");
    await w.locator("canvas").click();
    await w.getByTitle("棋盤設定").click();
    await w.getByLabel("全域運算引擎").selectOption("cpu");
    await click("關閉");
    await app.close();
    app = await launch();
    w = await app.firstWindow();
    await click("棋譜庫");
    await w.getByLabel("搜尋棋手").fill("秋山");
    await click("續弈");
    await expect(w.locator("footer")).toContainText("第 1 手");
    await click("虛手");
    await click("虛手");
    await expect(w.getByText(/AI 建議/)).toBeVisible({ timeout: 35000 });
    await expect(w.getByText(/AI 建議/)).toContainText("CPU");
    await expect(
      w.getByRole("button", { name: /判斷死子|清除標記/ }),
    ).toHaveCount(0);
    await w.screenshot({ path: info.outputPath("score.png") });
    await click("確認結果");
    // 終局後自動進入研究模式，才能復盤
    await click("分析設定");
    await w.getByLabel("復盤精度").selectOption("10");
    await click("分析設定");
    await click("AI 分析");
    await expect(w.locator(".match-info .totals")).toBeVisible({
      timeout: 35000,
    });
    await expect(w.locator(".review progress")).toHaveCount(0);
    await w.screenshot({ path: info.outputPath("review.png") });
    await app.close();
    app = await launch();
    w = await app.firstWindow();
    await click("棋譜庫");
    await w.getByLabel("搜尋棋手").fill("秋山");
    await w.locator(".entry").first().getByRole("button").last().click();
    // 重啟後不開啟分析即顯示上次結果
    await expect(w.locator(".match-info .totals")).toBeVisible();
    await click("分析設定");
    await expect(w.getByLabel("分析引擎")).toHaveValue("cpu");
    await expect(w.getByLabel("復盤精度")).toHaveValue("10");
    await click("分析設定");
    await click("AI 分析");
    await expect(w.locator(".match-info .totals")).toBeVisible({
      timeout: 10000,
    });
    await expect(w.locator(".review progress")).toHaveCount(0);
    await click("返回實戰");
    await click("棋譜庫");
    await expect(w.getByRole("button", { name: "續弈" })).toHaveCount(0);
    await click("關閉");
    await click("新對局");
    await w.getByLabel("計時方式").selectOption("fischer");
    await w.getByLabel("基本時間（秒）").fill("2");
    await click("開始對弈");
    await expect(w.getByText("白勝（黑超時）").first()).toBeVisible({
      timeout: 6000,
    });
  } finally {
    await app.close();
  }
});
test("悔至空盤仍能從棋譜庫復原，SGF 復盤固定原棋譜主線並跳回失誤前", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }, path) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ filePaths: [path], canceled: false }),
      });
    }, resolve("example.sgf"));
    const w = await app.firstWindow();
    const click = (name: string) =>
      w
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 5000 });
    await w.locator("canvas").click();
    await click("悔棋");
    await click("棋譜庫");
    await expect(w.locator(".entry p").first()).toContainText("0 手");
    await click("關閉");
    await click("開啟棋譜");
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await click("第 4 手 白 C3");
    await w.getByRole("tab", { name: "AI 分析" }).click();
    await click("分析設定");
    await w.getByLabel("復盤精度").selectOption("10");
    await click("分析設定");
    await click("AI 分析");
    await expect(w.locator(".match-info .totals")).toBeVisible({
      timeout: 45000,
    });
    await expect(w.locator(".review progress")).toHaveCount(0, {
      timeout: 45000,
    });
    // 停在分支上「重新復盤」，仍只復盤原棋譜主線
    await click("分析設定");
    await click("重新復盤");
    await expect(w.locator(".review progress")).toHaveCount(0, {
      timeout: 45000,
    });
    await w.getByRole("button", { name: /只看失誤/ }).click();
    // 篩選黑白按鈕（預設雙方 -> 黑棋 -> 白棋 -> 雙方）
    await expect(w.locator("button.cols")).toHaveCount(6);
    await click("篩選黑白");
    await expect(w.locator("button.cols")).toHaveCount(3);
    await click("篩選黑白");
    await expect(w.locator("button.cols")).toHaveCount(3);
    await click("篩選黑白");
    await expect(w.locator("button.cols")).toHaveCount(6);
    // 長清單只在側邊欄內捲動，頁面本身不跑版（CI 虛擬螢幕 DPI/字型度量不同，僅檢外層不溢出）
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(920, 680),
    );
    await expect
      .poll(() =>
        w.evaluate((checkInner) => {
          const d = document.documentElement;
          const body = document.querySelector(".analysis-body")!;
          return [
            d.scrollHeight - d.clientHeight,
            checkInner ? body.scrollHeight > body.clientHeight : true,
          ];
        }, !process.env.CI),
      )
      .toEqual([0, true]);
    await w.screenshot({ path: info.outputPath("small.png") });
    await expect(w.locator(".trend path.now")).toHaveCount(1);
    await expect(w.locator("button.cols")).toHaveCount(6);
    await expect(
      w.getByRole("button", { name: "查看第 4 手" }).locator(".stone.c2"),
    ).toBeVisible();
    await w.screenshot({ path: info.outputPath("branch-review.png") });
    await click("查看第 5 手");
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await expect(w.getByLabel("節點註解")).toHaveValue(/星位/);
    // 勝率曲線可拖動即時切換手數，且最左端回到復盤起點
    await w.getByRole("tab", { name: "AI 分析" }).click();
    const chart = w.getByRole("img", { name: "黑白勝率曲線" });
    await expectStableWidth(w.locator(".analysis-body"));
    const cbox = (await chart.boundingBox())!;
    // 圖表填滿面板寬度，首尾資料點只留 6px 內距
    const fit = await chart.evaluate((svg: SVGSVGElement) => {
      const points = svg.querySelector("polyline")!.points;
      return {
        view: svg.viewBox.baseVal.width,
        first: points.getItem(0).x,
        last: points.getItem(points.numberOfItems - 1).x,
      };
    });
    expect(Math.abs(fit.view - cbox.width)).toBeLessThan(1);
    expect(fit.first).toBeCloseTo(6);
    expect(Math.abs(cbox.width - fit.last - 6)).toBeLessThan(1);
    await w.mouse.move(cbox.x + cbox.width * 0.85, cbox.y + cbox.height / 2);
    await w.mouse.down();
    await w.mouse.move(cbox.x + 4, cbox.y + cbox.height / 2, { steps: 6 });
    await w.mouse.up();
    await expect(
      w.locator("footer").getByText("第 0 手", { exact: true }),
    ).toBeVisible();
    // 勝率曲線可滾輪左右放大與重設
    await w.mouse.move(cbox.x + cbox.width / 2, cbox.y + cbox.height / 2);
    const heading = w.locator(".trend strong");
    const titleBox = await heading.boundingBox();
    const meta = w.locator(".trend-meta");
    const metaBox = await meta.boundingBox();
    await w.mouse.wheel(0, -120);
    await expect(w.getByRole("button", { name: "重設縮放" })).toBeVisible();
    expect(await heading.boundingBox()).toEqual(titleBox);
    expect(await meta.boundingBox()).toEqual(metaBox);
    expect(await chart.boundingBox()).toEqual(cbox);
    const firstX = () =>
      chart
        .locator("polyline")
        .first()
        .evaluate((line: SVGPolylineElement) => line.points.getItem(0).x);
    const before = await firstX();
    await w.mouse.down({ button: "right" });
    await w.mouse.move(cbox.x + 8, cbox.y + cbox.height / 2, { steps: 4 });
    await w.mouse.up({ button: "right" });
    expect(await firstX()).toBeLessThan(before);
    await w.mouse.down({ button: "right" });
    await w.mouse.move(cbox.x + cbox.width - 8, cbox.y + cbox.height / 2);
    await w.mouse.up({ button: "right" });
    expect(await firstX()).toBeCloseTo(6);
    await expect(
      w.locator("footer").getByText("第 0 手", { exact: true }),
    ).toBeVisible();
    await click("重設縮放");
    await expect(w.getByRole("button", { name: "重設縮放" })).toHaveCount(0);
    expect(await heading.boundingBox()).toEqual(titleBox);
    expect(await chart.boundingBox()).toEqual(cbox);
    // 分析開著時開啟另一份棋譜，不必重按就自動復盤
    const other = info.outputPath("other.sgf");
    writeFileSync(other, "(;GM[1]SZ[19]KM[7.5];B[dd];W[pp])");
    await app.evaluate(({ dialog }, path) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ filePaths: [path], canceled: false }),
      });
    }, other);
    await click("開啟棋譜");
    await w.getByRole("button", { name: /只看失誤/ }).click({ timeout: 45000 });
    await expect(w.locator("button.cols")).toHaveCount(2, { timeout: 45000 });
  } finally {
    await app.close();
  }
});
import { cpSync, writeFileSync } from "node:fs";
test("全域引擎、停止復盤與即時分析恢復", async ({}, info) => {
  const gpu = process.env.IGO_TEST_GPU === "1";
  // 首次載入人類棋風模型時，可能還要調校另一組 OpenCL 參數。
  test.setTimeout(gpu ? 1050000 : 150000);
  const mode = gpu ? "gpu" : "cpu";
  const label = gpu ? gpuName : "CPU";
  if (gpu && !mac)
    cpSync(
      ".tools/opencltuning",
      info.outputPath("profile", "katago", "opencltuning"),
      { recursive: true },
    );
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    if (gpu)
      await expect(w.locator(".gpu-toast")).toContainText("初始化完成", {
        timeout: 900000,
      });
    const click = (name: string) =>
      w
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 6000 });
    await w.locator("canvas").click();
    await w.getByTitle("棋盤設定").click();
    await w.getByLabel("全域運算引擎").selectOption(mode);
    await click("關閉");
    await click("認輸");
    await click("確認認輸");
    await click("分析設定");
    await expect(w.getByLabel("分析引擎")).toHaveValue(mode);
    await w.getByLabel("搜尋精度").selectOption("0");
    await w.getByLabel("復盤精度").selectOption("3000");
    await click("分析設定");
    await click("AI 分析");
    await expect(w.locator(".review progress")).toBeVisible();
    await click("AI 分析");
    await click("分析設定");
    await w.getByLabel("復盤精度").selectOption("10");
    await click("重新復盤");
    await expect(w.locator(".match-info .totals")).toBeVisible({
      timeout: 45000,
    });
    await expect(w.locator(".review progress")).toHaveCount(0, {
      timeout: 45000,
    });
    await w.screenshot({ path: info.outputPath("acceleration.png") });
    await expect(w.locator(".odds")).toContainText("%", {
      timeout: 45000,
    });
    // 改了復盤精度也不自動重跑，按「重新復盤」才重算
    await click("AI 分析");
    await click("分析設定");
    await w.getByLabel("復盤精度").selectOption("3000");
    await click("分析設定");
    await click("AI 分析");
    await expect(w.locator(".match-info .totals")).toBeVisible();
    await expect(w.locator(".review progress")).toHaveCount(0);
    await click("分析設定");
    await click("重新復盤");
    await expect(w.locator(".review progress")).toBeVisible();
    await click("AI 分析");
    await expect(w.locator(".review progress")).toHaveCount(0);
    await click("AI 分析");
    if (gpu) {
      await click("AI 分析");
      await w.getByTitle("棋盤設定").click();
      await w.getByLabel("全域運算引擎").selectOption("auto");
      await click("關閉");
      await click("返回實戰");
      await click("新對局");
      await click("開始對弈");
      await click("虛手");
      await click("虛手");
      await expect(w.getByText(/AI 建議/)).toContainText(gpuName, {
        timeout: 45000,
      });
    }
  } finally {
    await app.close();
  }
});
test("小視窗操作與偏好保存，滑鼠預覽沿用畫布", async ({}, info) => {
  test.setTimeout(45000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(920, 680),
    );
    const canvas = w.locator("canvas");
    await expect(canvas).toBeVisible();
    await w.getByTitle("關閉音效").click();
    await w.getByTitle("切換主題").click();
    await w.getByTitle("棋盤設定").click();
    await w.getByText("顯示座標", { exact: true }).click();
    await w.getByRole("button", { name: "關閉", exact: true }).click();
    await w.reload();
    await expect(w.getByTitle("開啟音效")).toBeVisible();
    await expect(w.locator(".shell.light")).toBeVisible();
    await w.getByTitle("棋盤設定").click();
    await expect(w.getByLabel("顯示座標")).not.toBeChecked();
    await w.getByRole("button", { name: "關閉", exact: true }).click();
    await canvas.click();
    await w.waitForTimeout(200);
    await canvas.evaluate((c) => {
      const events = new MutationObserver((list) => {
        c.dataset.changes = String(list.length);
      });
      events.observe(c, {
        attributes: true,
        attributeFilter: ["width", "height"],
      });
    });
    await canvas.hover({ position: { x: 92, y: 92 } });
    await canvas.hover({ position: { x: 120, y: 92 } });
    await expect(canvas).not.toHaveAttribute("data-changes", /./);
    await w.screenshot({ path: info.outputPath("compact.png") });
    await w.getByTitle("收合面板").click();
    for (const name of ["虛手", "悔棋", "認輸"]) {
      const btn = w.getByRole("button", { name, exact: true });
      await expect(btn).toBeInViewport({ ratio: process.env.CI ? 0.9 : 0.99 });
    }
    await expect(w.getByTitle("旋轉棋盤")).toBeVisible();
    await expect(
      w.getByRole("button", { name: "研究模式", exact: true }),
    ).toBeDisabled();
    expect(
      await w.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await app.close();
  }
});
test("軟體更新可停用並記住偏好，手動檢查公開發行來源", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    await w.getByTitle("棋盤設定").click();
    const toggle = w.getByLabel("自動檢查並下載更新");
    await expect(toggle).toBeChecked();
    if (mac) {
      await expect(toggle).toBeDisabled();
      await expect(w.locator(".software-update")).toContainText(
        "目前僅支援 Windows x64 更新",
      );
      return;
    }
    if (process.env.IGO_TEST_RELEASES === "1" && process.env.IGO_EXE) {
      await expect(w.locator(".software-update")).toContainText(
        /尚無正式版本|已是最新版本|準備安裝|下載中/,
        { timeout: 80000 },
      );
    }
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await w.reload();
    await w.getByTitle("棋盤設定").click();
    await expect(toggle).not.toBeChecked();
    await expect(
      w.getByText(
        "iGo v" + (await app.evaluate(({ app }) => app.getVersion())),
        { exact: true },
      ),
    ).toBeVisible();
    if (
      process.env.IGO_TEST_RELEASES === "1" &&
      (await w.getByRole("button", { name: "檢查更新" }).isVisible())
    ) {
      await w.getByRole("button", { name: "檢查更新" }).click();
      await expect(w.locator(".software-update")).toContainText(
        /尚無正式版本|已是最新版本|準備安裝|下載中/,
        { timeout: 65000 },
      );
    }
    await w.screenshot({ path: info.outputPath("updates.png") });
  } finally {
    await app.close();
  }
});
test("收合側欄無捲軸、棋手並排、終局進研究模式與匯入棋譜自動儲存", async ({}, info) => {
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    await app.evaluate(({ dialog }, path) => {
      Object.assign(dialog, {
        showOpenDialog: async () => ({ filePaths: [path], canceled: false }),
        showMessageBoxSync: () => 1,
      });
    }, resolve("example.sgf"));
    const w = await app.firstWindow();
    // 匯出檔尚未更新時開啟其他棋譜會先詢問
    w.on("dialog", (dialog) => dialog.accept());
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].maximize(),
    );
    await expect(w.locator("canvas")).toBeVisible();
    const click = (name: string) =>
      w
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 5000 });
    await expectStableWidth(w.locator(".analysis-body"));
    const [black, white] = await Promise.all(
      [0, 1].map((i) => w.locator(".player").nth(i).boundingBox()),
    );
    expect(white!.y).toBe(black!.y);
    expect(white!.x).toBeGreaterThan(black!.x);
    await w.getByTitle("收合面板").click();
    expect(
      await w.evaluate(() => {
        const d = document.documentElement;
        return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight];
      }),
    ).toEqual([0, 0]);
    await w.getByTitle("展開面板").click();
    await w.locator("canvas").click();
    // 固定用 CPU，避免新設定檔的 GPU 調校拖慢判斷
    await w.getByTitle("棋盤設定").click();
    await w.getByLabel("全域運算引擎").selectOption("cpu");
    await click("關閉");
    await click("形勢判斷");
    const estimate = w.getByLabel("形勢判斷結果");
    await expect(estimate).toContainText("領先", { timeout: 45000 });
    await expect(estimate).toHaveAttribute("title", /貼 7\.5/);
    await expect(w.locator("footer .estimate")).toBeVisible();
    const strict = w
      .getByLabel("判定鬆緊")
      .getByRole("button", { name: "嚴格" });
    await strict.click();
    await expect(strict).toHaveAttribute("aria-pressed", "true");
    await w.screenshot({ path: info.outputPath("estimate.png") });
    // 對局中落子後自動關閉
    await w.locator("canvas").click({ position: { x: 120, y: 120 } });
    await expect(estimate).toHaveCount(0);
    await click("悔棋");
    await click("認輸");
    await click("確認認輸");
    await w.getByRole("tab", { name: "棋譜樹" }).click();
    await expect(w.locator(".research")).toBeVisible();
    await expect(w.locator("footer")).toContainText("黑勝（白認輸）");
    await expect(w.locator(".match-info .trophy")).toHaveCount(1);
    await expect(w.locator(".match-info em")).toHaveText("黑勝（白認輸）");
    await click("返回實戰");
    await expect(w.locator(".match-info")).toBeVisible();
    await expect(w.locator(".player").nth(0).locator(".trophy")).toBeVisible();
    await expect(w.locator(".player").nth(1).locator(".trophy")).toHaveCount(0);
    await click("棋譜庫");
    await expect(w.locator(".entry .trophy")).toHaveCount(1);
    await click("關閉");

    await click("開啟棋譜");
    await w.getByLabel("節點註解").fill("自動儲存註解");
    await click("返回實戰");
    await click("開啟棋譜");
    await click("棋譜庫");
    // 實戰一筆、含註解的匯入一筆、原始內容重新匯入一筆
    await expect(w.locator(".entry")).toHaveCount(3);
    // 依更新時間排序：實戰（開啟棋譜庫時存檔）、重新匯入、含註解
    await w.locator(".entry").nth(2).getByRole("button").last().click();
    await expect(w.getByLabel("節點註解")).toHaveValue("自動儲存註解");
    await click("開啟棋譜");
    await click("棋譜庫");
    await expect(w.locator(".entry")).toHaveCount(3);
  } finally {
    await app.close();
  }
});
test("對局研究另開視窗，試下帶手數且不影響實戰", async ({}, info) => {
  test.setTimeout(90000);
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    const w = await app.firstWindow();
    await w.getByTitle("棋盤設定").click();
    await w.getByLabel("全域運算引擎").selectOption("cpu");
    await w.getByRole("button", { name: "關閉", exact: true }).click();
    await w.locator("canvas").click();
    const opened = app.waitForEvent("window");
    await w.getByRole("button", { name: "對局研究", exact: true }).click();
    const study = await opened;
    const board = study.locator("canvas");
    await expect(board).toBeVisible();
    const undo = study.getByRole("button", { name: "退一手" });
    const clear = study.getByRole("button", { name: "清除試下" });
    await expect(study.getByRole("button")).toHaveCount(3);
    await expect(undo).toBeDisabled();
    const side = (await board.boundingBox())!.width;
    const click = (x: number, y: number) =>
      board.click({ position: { x: (side * x) / 20, y: (side * y) / 20 } });
    await click(4, 4);
    await click(16, 16);
    await expect(undo).toBeEnabled();
    const before = await board.boundingBox();
    await study.getByRole("button", { name: "形勢判斷" }).click();
    expect(await board.boundingBox()).toEqual(before);
    await expect(study.getByLabel("形勢判斷結果")).toContainText(/領先|持平/, {
      timeout: 45000,
    });
    // 判斷結果出現後版面不移動
    expect(await board.boundingBox()).toEqual(before);
    await study.screenshot({ path: info.outputPath("match-study.png") });
    await w.screenshot({ path: info.outputPath("match.png") });
    await expect(w.locator("footer")).toContainText("第 1 手");
    // 最小視窗也放得下整列
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((v) => v.getTitle() !== "iGo 圍棋")!
        .setSize(520, 600),
    );
    await expect
      .poll(() =>
        study
          .locator("footer")
          .evaluate(
            (el) => innerWidth < 530 && el.scrollWidth <= el.clientWidth,
          ),
      )
      .toBe(true);
    await study.screenshot({ path: info.outputPath("match-study-small.png") });
    await undo.click();
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(undo).toBeDisabled();
    await click(4, 4);
    // 對局研究中落子不關閉形勢判斷
    await expect(clear).toBeEnabled();
    await expect(study.getByLabel("形勢判斷結果")).toBeVisible();
    await clear.click();
    await expect(clear).toBeDisabled();
    // 局面沒變時沿用同一個視窗
    await w.getByRole("button", { name: "對局研究", exact: true }).click();
    expect(app.windows()).toHaveLength(2);
  } finally {
    await app.close();
  }
});

test("野狐匯入：記住帳號、依日期一鍵匯入主線，重複匯入略過", async ({}, info) => {
  const app = await _electron.launch({
    executablePath: process.env.IGO_EXE,
    args: [
      ...(process.env.IGO_EXE ? [] : ["."]),
      "--user-data-dir=" + info.outputPath("profile"),
    ],
  });
  try {
    // 以假回應取代野狐伺服器
    await app.evaluate(() => {
      const game = (chessid: string, date: string) => ({
        chessid,
        blacknick: "甲",
        whitenick: "乙",
        starttime: date + " 21:56:08",
        movenum: 2,
        winner: 2,
      });
      globalThis.fetch = async (url) => {
        const address = String(url);
        const body = address.includes("QueryUserInfoPanel")
          ? { result: 0, uid: "12" }
          : address.includes("YHWQFetchChessList")
            ? {
                result: 0,
                chesslist: [game("2", "2026-02-01"), game("1", "2026-01-01")],
              }
            : {
                result: 0,
                chess:
                  "(;GM[1]SZ[19]PB[甲]PW[乙]KM[375]RU[Chinese]AP[foxwq];B[pd](;W[dd]C[解說])(;W[ot]))",
              };
        return new Response(JSON.stringify(body));
      };
    });
    const w = await app.firstWindow();
    const action = (name: string) =>
      w.getByRole("button", { name, exact: true }).click();
    const entries = w.locator("dialog .entry");
    await action("野狐匯入");
    // 不查詢也能儲存暱稱
    const save = w
      .locator("dialog")
      .getByRole("button", { name: "儲存", exact: true });
    await w.getByLabel("野狐暱稱").fill("丁");
    await save.click();
    await expect(save).toBeDisabled();
    await action("關閉");
    await action("野狐匯入");
    await expect(w.getByLabel("野狐暱稱")).toHaveValue("丁");
    await expect(entries).toHaveCount(2);
    for (const name of ["甲", "丙"]) {
      await w.getByLabel("野狐暱稱").fill(name);
      await action("查詢");
      await expect(entries).toHaveCount(2);
    }
    await w.getByLabel("日期範圍").selectOption("custom");
    await w.getByLabel("起始日期").fill("2026-02-01");
    await expect(entries).toHaveCount(1);
    await action("匯入符合的 1 盤");
    await expect(w.locator("dialog")).toContainText("新增 1 盤");
    await w.getByLabel("日期範圍").selectOption("");
    await action("匯入符合的 2 盤");
    await expect(w.locator("dialog")).toContainText(
      "新增 1 盤，略過已匯入 1 盤",
    );
    // 已儲存與最近查詢分開，最近查詢最多 5 個
    const saved = w.getByRole("group", { name: "已儲存" });
    const recent = w.getByRole("group", { name: "最近查詢" });
    for (const name of ["戊", "己", "庚", "辛"]) {
      await w.getByLabel("野狐暱稱").fill(name);
      await action("查詢");
      await expect(entries).toHaveCount(2);
    }
    await expect(saved.getByRole("button", { name: /^移除/ })).toHaveCount(1);
    await expect(recent.getByRole("button", { name: /^移除/ })).toHaveCount(5);
    await expect(
      recent.getByRole("button", { name: "甲", exact: true }),
    ).toHaveCount(0);
    await w.getByLabel("野狐暱稱").fill("丙");
    await save.click();
    await expect(saved.getByRole("button", { name: /^移除/ })).toHaveCount(2);
    await expect(recent.getByRole("button", { name: /^移除/ })).toHaveCount(4);
    await action("查詢");
    await expect(entries).toHaveCount(2);
    await w.screenshot({ path: info.outputPath("foxwq.png") });
    await entries.first().getByRole("button", { name: "匯入" }).click();
    await expect(w.locator("dialog")).toHaveCount(0);
    await expect(
      w.locator("footer").getByText("第 2 手", { exact: true }),
    ).toBeVisible();
    await action("棋譜庫");
    await expect(entries).toHaveCount(2);
    await action("本機對弈");
    await expect(entries).toHaveCount(0);
    await action("野狐");
    await expect(entries).toHaveCount(2);
    await w.screenshot({ path: info.outputPath("library-source.png") });
    await action("關閉");
    await action("野狐匯入");
    await expect(w.getByLabel("野狐暱稱")).toHaveValue("丙");
    await action("移除 丁");
    await expect(
      w.getByRole("button", { name: "丁", exact: true }),
    ).toHaveCount(0);
  } finally {
    await app.close();
  }
});
