# 15 公開專案文件與狀態同步

Type: documentation
Progress: resolved
Blocked by: none

## 範圍

同步 v0.6.2 發布與安裝狀態，新增 MIT 授權、安全政策、貢獻指南、備份說明和 Issue 範本。第 7 階段品質審查不在範圍內。

## Answer

依使用者決定採 MIT 授權並啟用 GitHub 私密漏洞回報，API 查詢回傳啟用。

核對時發現文件記載的資料目錄錯誤。打包版的 package.json 沒有 productName，實際使用 `%APPDATA%\igo-desktop`，本機的 `igo.sqlite` 也在該處。`%APPDATA%\iGo 圍棋` 屬於 preview.mjs 產生的預覽版。已更正 README、發布流程並寫入[備份說明](../../../docs/BACKUP.md)。程式未變更。

備份與復原指令未實際執行復原演練。Issue 範本未在 GitHub 介面實測。

## Comments

[返回任務索引](../map.md)
