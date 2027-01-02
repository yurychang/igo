# iGo 測試與驗收

## 選擇檢查

先依 [README](../README.md) 準備 Windows x64 或 Apple 晶片的 Mac、相依套件與引擎。在專案根目錄執行。

| 變更 | 指令與通過條件 |
| --- | --- |
| 文字與追蹤文件 | 核對相對連結、任務索引與欄位、版本和證據。執行 `git diff --check`，提交前再檢查暫存區。 |
| 棋規、SGF、時鐘、SQLite、AI | `pnpm test`。檢查真實引擎案例 (Windows 與 macOS) 有執行且通過。 |
| React、Electron、IPC | `pnpm build` 檢查型別與建置，再以 `pnpm test:e2e` 操作隔離的桌面設定檔。 |
| Windows 發行內容 | 依[發布流程](RELEASE.md)重建後，用該版本執行下列測試。 |

## CI 與本機測試分界

GitHub Actions (`windows-latest`) 為共享低核心虛擬機且無獨立 GPU，以下測試會依環境自動調整或保留於本機執行:

- **Vitest 並行控制**: `vitest.config.ts` 於 `CI=true` 時關閉跨檔並行 (`fileParallelism: false`)，避免 `analysis.test.ts` 與 `engine.test.ts` 同時啟動多支 KataGo 互搶 CPU。
- **1 秒效能基準測試**: `src/analysis.test.ts` 將「常駐引擎地盤與死子正確率」(固定搜尋次數，CI 與本機皆跑) 與「1 秒內完成之本機效能基準」(預設僅於 `!CI` 執行，可用 `IGO_TEST_PERF=1` 強制啟用) 拆開，避免共享虛擬機效能波動造成誤報。
- **硬體與外部網路 E2E**: OpenCL GPU 實測 (`IGO_TEST_GPU=1`) 與真實 GitHub Releases 線上查詢 (`IGO_TEST_RELEASES=1`) 僅於本機手動啟用。
- **Playwright CI 容錯**: `playwright.config.ts` 於 `CI=true` 時啟用 120 秒單測上限與失敗重試 1 次，並略過依賴特定作業系統字型/DPI 的側邊欄內部捲軸像素高度檢查 (仍嚴格驗證外層頁面不溢出)。

## 打包版回歸

在新的 PowerShell 視窗執行。若要測試安裝後版本，把第一行替換為實際安裝路徑。測試輸出位於 test-results，下一次執行前請先保存需要的畫面。

```powershell
$env:IGO_EXE = (Resolve-Path 'release/windows/0.7.0/win-unpacked/iGo.exe').Path
pnpm exec playwright test
```

有相符的本機 GPU 調校資料時，確認 `.tools/opencltuning` 可用，再於同一視窗設定 `$env:IGO_TEST_GPU = '1'` 並重跑。檢查復盤、停止後恢復分析及死子判定顯示 OpenCL。結束後關閉測試用 PowerShell，避免後續開發測試沿用舊程式。

macOS 以 `pnpm package:mac` 打包後執行:

```sh
version=$(node -p "require('./package.json').version")
IGO_EXE="$PWD/release/mac/$version/mac-arm64/iGo 圍棋.app/Contents/MacOS/iGo 圍棋" pnpm exec playwright test
```

加上 `IGO_TEST_GPU=1` 會改以 Metal 驗證復盤與死子判定，不需要調校資料。

## 更新驗證

v0.6.2 通過 11 項打包版桌面測試（含 OpenCL）及 35 項單元與整合測試，包括匿名請求、附件轉址限制、取消及摘要驗證。安裝檔與免安裝版 128 個檔案逐一比對相符。完整與正式依賴的 `pnpm audit` 都沒有已知漏洞。

v0.6.1 已通過 32 項單元及整合測試與 11 項打包版桌面測試。自動及手動檢查使用真實私人儲存庫，當時沒有正式版。下載內容及損壞案例使用模擬資料。安裝檔解出的 128 個檔案與免安裝版逐檔核對一致。

- `pnpm exec vitest run src/updates.test.ts` 使用模擬發行來源檢查版本排序、平台檔名、摘要、檔案遭更改、取消、重試與無權存取。
- 要測試真實來源，依上方設定 IGO_EXE，再執行 `$env:IGO_TEST_RELEASES="1"; pnpm exec playwright test -g 軟體更新`。此測試以匿名 HTTPS 自動和手動查詢，可能下載新版，不按安裝。
- 先用 舊版到 v0.6.2 驗證手動升級。自動安裝需以已安裝的 v0.6.2 和後續正式版測試。核對未存研究阻擋、按「更新並重啟」後不出現確認框並直接重啟、版本、實戰與時鐘保留。

## v0.9.0 發布與驗證紀錄

- [Release Windows](https://github.com/yurychang/igo/actions/runs/52120893573) 通過建置、引擎與模型校驗、單元與整合測試 (49 項通過、1 項效能基準於 CI 略過)、15 項打包版桌面測試與發布驗證。[v0.9.0](https://github.com/yurychang/igo/releases/tag/v0.9.0) 三項附件均通過匿名下載校驗，正式安裝檔摘要見[任務 11](../.scratch/igo/issues/11-release-readiness.md)。
- 本機通過 50 項單元與整合測試。開發版的 15 項桌面測試在提交 `c67192b` 通過，之後的音效調整已完整還原。
- 落子與提子音效尚無人工試聽紀錄。
- 尚未執行此版打包版 OpenCL 實測、安裝、解除安裝或跨版本升級。

## v0.8.3 發布與驗證紀錄

- [Release Windows](https://github.com/yurychang/igo/actions/runs/52026116292) 通過建置、引擎與模型校驗、打包版測試與發布驗證。[v0.8.3](https://github.com/yurychang/igo/releases/tag/v0.8.3) 三項附件均通過匿名下載校驗，正式安裝檔摘要見[任務 11](../.scratch/igo/issues/11-release-readiness.md)。
- 本機通過 50 項單元與整合測試及 14 項打包版桌面測試，涵蓋棋譜庫 AI 設定展開與收合、棋力切換、進階搜尋和續弈。另以打包版驗證 OpenCL 預熱、復盤、死子判定及連線自動與手動檢查更新。
- 尚未執行此版安裝、解除安裝或跨版本升級。

## v0.8.2 發布與驗證紀錄

- [Release Windows](https://github.com/yurychang/igo/actions/runs/51996477141) 已通過建置、引擎與模型校驗、打包版測試與發布驗證。[v0.8.2](https://github.com/yurychang/igo/releases/tag/v0.8.2) 的三項附件均通過匿名下載校驗，詳見[任務 11](../.scratch/igo/issues/11-release-readiness.md)。
- 本機通過 48 項單元與整合測試、14 項開發版及 14 項打包版桌面測試。開發版另以 OpenCL 驗證啟動預熱、復盤與死子判定。打包版已連線驗證自動與手動檢查更新。
- 尚未執行此版安裝、解除安裝或跨版本升級。

## v0.8.1 發布與驗證紀錄

- 形勢判斷與自動點目速度及準確率優化、建議落點編號與分支記憶合併後，通過 46 項單元與整合測試 (`pnpm test`)、12 項桌面端 Playwright E2E 測試 (`pnpm test:e2e`) 與本機 OpenCL GPU E2E 測試 (`IGO_TEST_GPU=1`)，並經 `pnpm release:prepare -- --tag v0.8.1` 核對版本與變更紀錄。
- Windows x64 安裝檔打包、免安裝版引擎校驗、打包版 E2E 與 GitHub Release 發布交由 [Release Windows](../.github/workflows/release.yml) 自動化流程執行與複驗。

## v0.8.0 發布與驗證紀錄

- 介面大改版與互動優化後通過 43 項單元與整合測試 (`pnpm test`) 及 12 項桌面端 Playwright E2E 測試 (`pnpm test:e2e`)，並經 `pnpm release:prepare -- --tag v0.8.0` 核對版本與變更紀錄。
- Windows x64 安裝檔打包、免安裝版引擎校驗、打包版 E2E 與 GitHub Release 發布交由 [Release Windows](../.github/workflows/release.yml) 自動化流程執行與複驗。

## v0.7.0 發布與驗證紀錄

- 對應提交 `e82952f`，通過 37 項單元與整合測試及 12 項打包版桌面測試 (含 OpenCL 復盤、恢復分析與自動死子判定)。免安裝版兩個模型皆通過 `verify-engines.mjs` 雜湊檢查。
- [正式版](https://github.com/yurychang/igo/releases/tag/v0.7.0)三項附件 (`iGo-Setup-0.7.0-x64.exe`、`iGo-Setup-0.7.0-x64.exe.sha256`、`THIRD-PARTY-NOTICES.txt`) 的大小、GitHub digest 與本機一致; 匿名下載安裝檔比對 SHA-256 相符。
- 打包版匿名自動與手動檢查公開發行來源 (`IGO_TEST_RELEASES=1`) 通過。跨版本自動安裝實測與系統驗收仍見[任務 09](../.scratch/igo/issues/09-installation-testing.md)。

## v0.6.2 發布與安裝紀錄

- [正式版](https://github.com/yurychang/igo/releases/tag/v0.6.2)三項附件的大小和雜湊與本機一致。
- 打包版匿名自動、手動查詢通過。以更新模組模擬較低版號，實際下載公開附件並通過安裝前複驗，未執行安裝。
- Windows 11 x64（組建 26300）以 `/S` 安裝，核對安裝紀錄、捷徑、主程式、app.asar 與兩個模型。以已安裝的 iGo.exe 和隔離設定檔通過雙人棋局、KataGo 實戰兩項桌面測試。

未測試捷徑離線啟動、含中文與空格的安裝路徑、跨版本升級和解除安裝，下方矩陣各列仍為待測。詳見[任務 09](../.scratch/igo/issues/09-installation-testing.md)。

## v0.6.0 歷史證據

依[交付紀錄](../.scratch/igo/spec.md)，程式基準為 `5e9059d`。28 項單元與整合測試、10 項桌面測試通過，包含 OpenCL。桌面測試使用從 NSIS 解出的程式，127 個檔案逐一比對與免安裝版相符。下表保留尚未實測的系統操作。

## 系統驗收矩陣

使用可還原的測試環境及測試棋譜。逐項記錄 OS 組建、硬體、前後版本、安裝檔雜湊、結果與證據至[任務 09](../.scratch/igo/issues/09-installation-testing.md)。

| 操作及預期結果 | Windows 10 x64 | Windows 11 x64 |
| --- | --- | --- |
| 乾淨安裝到含空格和中文的路徑，從開始功能表離線啟動並完成 CPU 應手 | 待測 | 待測 |
| 建立計時實戰和研究分支，關閉後重啟，核對原實戰可續弈 | 待測 | 待測 |
| 由舊版安裝程式升級，核對棋譜、剩餘時間、偏好和研究副本 | 待測 | 待測 |
| 解除安裝，核對程式與捷徑移除，重裝後核對棋譜庫仍在 | 待測 | 待測 |

從 v0.5.1 免安裝版接續資料可另作相容性測試，仍需兩個可安裝版本驗證升級。
