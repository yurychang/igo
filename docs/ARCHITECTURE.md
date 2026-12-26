# iGo 架構

## 從落子到續弈

1. [棋盤](../src/Board.tsx)將滑鼠位置轉回原始棋盤座標。旋轉和鏡射只影響顯示。
2. 實戰經 [Zustand 狀態](../src/store.ts)、[計時](../src/clock.ts)及[棋規](../src/game.ts)產生下一個局面。歷史透過 previous 串接，供悔棋、計時還原和棋譜匯出使用。
3. [紀錄轉換](../src/records.ts)將歷史攤平成快照及 SGF，經 [preload](../preload.cjs) 送往 [Electron 主程序](../main.ts)。[SQLite](../archive.ts) 的 games 以識別碼更新同一局。未結束且有快照的紀錄才可續弈。
4. 研究模式操作獨立的[棋譜樹](../src/study.ts)。[SGF 模組](../src/sgf.ts)處理文字結構，主程序負責選檔、解碼、修改時間檢查與暫存檔替換。研究副本的快照為空，內容變更時自動寫回棋譜庫。實戰紀錄的研究另用新識別碼。匯入時以 SGF 內容比對既有副本。

## AI 請求

| 入口 | 程序與資料 | 結束方式 |
| --- | --- | --- |
| AI 對弈 | [GTP](../engine.ts) 回傳一步，依目前局面驗證 | 暫停或換局取消舊應手 |
| 即時分析與提示 | 共用 [JSON 分析](../analyzer.ts)程序串流，依請求識別碼分流 | 切換局面或關閉僅中止當前任務，視窗關閉或重設時釋放 |
| 形勢判斷、全局復盤與死子建議 | 共用分析程序（啟動時依運算偏好背景預熱），依模型、局面與足夠搜尋深度查詢 evaluations；即時分析開啟時形勢判斷直接沿用地盤。復盤結果依路線存入 reviews | 停止或離開僅中止當前任務，保留常駐引擎以縮短後續回應時間 |

主程序持有檔案、資料庫與子程序。渲染程序透過隔離的 preload 介面請求操作。運算偏好與顯示設定存於 localStorage，自訂引擎路徑由主程序保存在使用者資料目錄的 `katago/paths.json`。

## 公開更新

[更新模組](../updates.ts)使用主程序的 fetch 匿名查詢 GitHub Releases API。下載只接受 API 直接回應或一次轉向 https://release-assets.githubusercontent.com 的 302 回應。主程序決定版本、附件 ID、下載位置與啟動參數，渲染程序只取得狀態和操作介面。安裝檔下載到使用者資料目錄的 updates 子目錄，完整接收後比對大小與 SHA-256，安裝前重新驗證。安裝版由 NSIS 更新，免安裝版則開啟精靈。更新設定不影響離線對弈。

## 架構決策

- [0001 桌面技術與平台界線](adr/0001-cross-platform-desktop.md)
- [0002 實戰與研究分開保存](adr/0002-local-match-history.md)
- [0003 運算偏好與資源管理](adr/0003-compute-preferences.md)
- [0004 原生引擎與應用程式分開封裝](adr/0004-engine-packaging.md)
