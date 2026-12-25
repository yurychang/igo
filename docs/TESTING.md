# iGo 測試與驗收

## 選擇檢查

先依 [README](../README.md) 準備 Windows x64、相依套件與引擎。在專案根目錄執行。

| 變更 | 指令與通過條件 |
| --- | --- |
| 文字與追蹤文件 | 核對相對連結、任務索引與欄位、版本和證據。執行 `git diff --check`，提交前再檢查暫存區。 |
| 棋規、SGF、時鐘、SQLite、AI | `pnpm test`。檢查 Windows 限定的真實引擎案例有執行且通過。 |
| React、Electron、IPC | `pnpm build` 檢查型別與建置，再以 `pnpm test:e2e` 操作隔離的桌面設定檔。 |
| Windows 發行內容 | 依[發布流程](RELEASE.md)重建後，用該版本執行下列測試。 |

## 打包版回歸

在新的 PowerShell 視窗執行。若要測試安裝後版本，把第一行替換為實際安裝路徑。測試輸出位於 test-results，下一次執行前請先保存需要的畫面。

```powershell
$env:IGO_EXE = (Resolve-Path 'release/windows/win-unpacked/iGo.exe').Path
pnpm exec playwright test
```

有相符的本機 GPU 調校資料時，確認 `.tools/opencltuning` 可用，再於同一視窗設定 `$env:IGO_TEST_GPU = '1'` 並重跑。檢查復盤、停止後恢復分析及死子判定顯示 OpenCL。結束後關閉測試用 PowerShell，避免後續開發測試沿用舊程式。

## v0.6.0 歷史證據

依[交付紀錄](../.scratch/igo/spec.md)，程式基準為 `5e9059d`。28 項單元與整合測試、10 項桌面測試通過，包含 OpenCL。桌面測試使用從 NSIS 解出的程式，127 個檔案逐一比對與免安裝版相符。下表保留尚未實測的系統操作。

## 系統驗收矩陣

使用可還原的測試環境及測試棋譜。逐項記錄 OS 組建、硬體、前後版本、安裝檔雜湊、結果與證據至[任務 09](../.scratch/igo/issues/09-installation-testing.md)。

| 操作及預期結果 | Windows 10 x64 | Windows 11 x64 |
| --- | --- | --- |
| 乾淨安裝到含空格和中文的路徑，從開始功能表離線啟動並完成 CPU 應手 | 待測 | 待測 |
| 建立計時實戰和研究分支，關閉後重啟，核對原實戰可續弈 | 待測 | 待測 |
| 由舊版安裝程式升級，核對棋譜、剩餘時間、偏好和研究副本 | 缺前版安裝基準 | 缺前版安裝基準 |
| 解除安裝，核對程式與捷徑移除，重裝後核對棋譜庫仍在 | 待測 | 待測 |

從 v0.5.1 免安裝版接續資料可另作相容性測試，仍需兩個可安裝版本驗證升級。
