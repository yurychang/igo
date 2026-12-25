# 安全政策

## 支援版本

只修正[最新正式版](https://github.com/yurychang/igo/releases/latest)。回報前請先確認問題在最新版仍可重現。

## 回報漏洞

請使用 GitHub 私密漏洞回報。到 [Security 分頁](https://github.com/yurychang/igo/security)選「Report a vulnerability」，或直接開啟[回報表單](https://github.com/yurychang/igo/security/advisories/new)。需要登入 GitHub。請勿用公開 Issue、Pull Request 或討論張貼漏洞細節。

回報內容建議包含版本、Windows 版本、重現步驟、影響範圍和可行的緩解方式。附上的棋譜、紀錄檔與畫面請先移除個人資料。

本專案由個人維護，沒有保證回覆或修復的時限。修正會發布為更高版本，並在版本紀錄說明。

## 已知邊界

- 安裝程式沒有數位簽章。更新程式以 GitHub 提供的 SHA-256 驗證完整性，無法獨立驗證發行者身分。
- 自訂 KataGo 執行檔會以目前使用者權限執行，只選擇可信任的檔案。
