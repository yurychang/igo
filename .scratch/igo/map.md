# iGo 任務索引

[規格](spec.md) · [產品路線](../../ROADMAP.md) · [測試與驗收](../../docs/TESTING.md)

01–07 依現有實作與交付紀錄回補。Git 從 v0.5.1 才開始追蹤，早期階段共用同一個可查基準。進度以各任務檔為準。

| 編號 | 階段 | 任務 | 進度 | 依賴 |
| --- | --- | --- | --- | --- |
| 01 | 1 | [雙人對弈與棋規](issues/01-core-game.md#answer) | resolved | none |
| 02 | 2 | [SGF 與研究模式](issues/02-sgf-research.md#answer) | resolved | none |
| 03 | 3 | [KataGo 對弈](issues/03-katago.md#answer) | resolved | none |
| 04 | 4 | [即時分析](issues/04-live-analysis.md#answer) | resolved | none |
| 05 | 5 | [全局復盤、棋譜庫與計時計分](issues/05-review-library.md#answer) | resolved | none |
| 06 | 5.1 | [GPU 加速與程序管理](issues/06-gpu-acceleration.md#answer) | resolved | none |
| 07 | 6 | [介面、效能和 Windows 打包](issues/07-windows-packaging.md#answer) | resolved | none |
| 08 | 7 提案 | [全專案品質審查](issues/08-quality-review.md) | open | none |
| 09 | 發布驗收 | [Windows 安裝與升級驗證（已驗證 Windows 11 本機安裝）](issues/09-installation-testing.md) | open | none |
| 10 | v0.13.0 | [macOS 支援](issues/10-macos-support.md#answer) | resolved | none |
| 11 | 發布追蹤 | [授權、簽章和發布決策（v0.9.0 已發布）](issues/11-release-readiness.md) | open | 08, 09 |
| 12 | 6.1 | [文件與狀態整理](issues/12-documentation.md#answer) | resolved | none |
| 13 | 0.6.1 | [Windows 自動更新](issues/13-auto-update.md#answer) | resolved | none |
| 14 | 0.6.2 | [公開前檢查與免登入更新](issues/14-public-updates.md#answer) | resolved | none |
| 15 | 0.6.2 | [公開專案文件與狀態同步](issues/15-public-project-docs.md#answer) | resolved | none |
| 16 | 0.7.0 | [對局介面調整與研究自動儲存](issues/16-match-ui-autosave.md#answer) | resolved | none |
| 17 | 0.7.0 | [側邊欄分頁與全局復盤整合](issues/17-sidebar-tabs.md#answer) | resolved | 16 |
| 18 | 0.7.0 | [形勢判斷](issues/18-position-estimate.md#answer) | resolved | 17 |
| 19 | 0.7.0 | [盤面標記、棋譜瀏覽與棋譜庫標題](issues/19-board-browse.md#answer) | resolved | 18 |
| 20 | 0.7.0 | [終局自動判斷死子](issues/20-auto-dead-stones.md#answer) | resolved | 19 |
| 21 | 0.7.0 | [分析面板跑版、手數線與目前位置](issues/21-panel-layout.md#answer) | resolved | 20 |
| 22 | 0.7.0 | [保存全局復盤結果](issues/22-saved-reviews.md#answer) | resolved | 21 |
| 23 | 0.7.0 | [AI 分析標示棋譜下一手](issues/23-next-move.md#answer) | resolved | 22 |
| 24 | 0.7.0 | [保留即時分析結果與隱藏復盤進度條](issues/24-live-cache.md#answer) | resolved | 23 |
| 25 | 未發布 | [合併對局面板與對局研究視窗](issues/25-match-study.md#answer) | resolved | 24 |
| 26 | 未發布 | [建議落點編號在改走其他分支後移除](issues/26-suggestion-numbers.md#answer) | resolved | 25 |
| 27 | 未發布 | [AI 推薦與棋譜下一手重疊時提供走法選項](issues/27-overlap-choice.md#answer) | resolved | 26 |
| 28 | 未發布 | [全局復盤吻合率分黑白](issues/28-match-by-color.md#answer) | resolved | 27 |
| 29 | 未發布 | [研究模式側邊欄顯示棋手資訊](issues/29-research-players.md#answer) | resolved | 28 |
| 30 | 未發布 | [棋譜庫卡片整張可點開 AI 詳情](issues/30-library-card.md#answer) | resolved | 29 |
| 31 | 未發布 | [合併分析與復盤按鈕並調整版面](issues/31-merge-analysis.md#answer) | resolved | 30 |
| 32 | 未發布 | [形勢判斷結果移到棋盤下方](issues/32-estimate-footer.md#answer) | resolved | 31 |
| 33 | 未發布 | [結束試下按鈕與移除走棋譜下一手](issues/33-end-trial.md#answer) | resolved | 32 |
| 34 | 未發布 | [復盤不自動重跑](issues/34-review-no-rerun.md#answer) | resolved | 33 |
| 35 | 未發布 | [野狐棋譜貼目顯示 375](issues/35-foxwq-komi.md#answer) | resolved | 34 |
| 36 | v0.12.1 | [野狐棋譜匯入與棋譜來源篩選](issues/36-foxwq-import.md#answer) | resolved | 35 |
| 37 | v0.12.1 | [滾輪換手方向設定](issues/37-wheel-direction.md#answer) | resolved | 36 |
| 38 | v0.12.2 | [勝率曲線黑白配色與左右留白](issues/38-winrate-chart.md#answer) | resolved | 37 |
| 39 | v0.12.2 | [升級 pnpm 12](issues/39-pnpm-12.md#answer) | resolved | 38 |
