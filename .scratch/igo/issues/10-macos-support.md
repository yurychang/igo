# 10 macOS 支援

Type: task
Progress: resolved
Blocked by: none

## 範圍

讓 iGo 可在 Apple 晶片的 Mac 建置與執行，包含內建 KataGo。原為移植評估，2027-01-03 依使用者要求改為實作。

## Answer

- KataGo 沒有 macOS 執行檔，`pnpm engines:fetch` 在 Mac 改為從 v1.19.0 原始碼編譯 Metal 與 Eigen 引擎，成品只連結系統程式庫，最低 macOS 13。取捨見 [ADR 0005](../../../docs/adr/0005-macos-engines.md)。
- GPU 在 macOS 顯示為 Metal，無調校階段。分析引擎的批次上限由 32 降為 8，避免剛啟動時逐一編譯各種批次大小。
- 使用系統視窗按鈕、中文應用程式選單與 ⌘ 快速鍵。關閉視窗後可從 Dock 重開。
- `pnpm package:mac` 產生臨時簽章的 App 與 DMG。更新功能在 macOS 停用。

驗證 (2027-01-03，Apple M4，macOS 27.3.1，Node.js 26): 單元與整合測試 60 項通過 (略過 1 項 Windows 限定)，打包版桌面測試 17 項通過，另以 Metal 重跑復盤與死子判定通過。Metal 與 CPU 對同一局面的勝率差 0.0002、地盤差最大 0.0013。19 路 b20 模型暖機後，Metal 約 160–190 次/秒，CPU 約 30–50 次/秒。DMG 掛載後模型雜湊與簽章核對通過。

待驗證: 系統視窗按鈕的實際外觀、其他 Mac 與較舊的 macOS、從「應用程式」資料夾長期使用。

未包含: Intel Mac、Apple 開發者簽章與公證、自動更新、CI 發布。

## Comments

[返回任務索引](../map.md)
