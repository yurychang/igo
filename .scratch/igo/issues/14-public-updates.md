# 14 公開前檢查與免登入更新

Type: feature
Progress: resolved
Blocked by: none

## 範圍

修補依賴，移除更新所需的外部登入工具，以 noreply 地址重建提交並檢查歷史和 Windows 打包版。通過後公開原始碼。

## Answer

v0.6.2 以匿名 HTTPS 取得公開發行資料及附件，限制下載主機並再次核對 SHA-256。升級執行環境與建置依賴，完整和正式依賴稽核均無已知漏洞。歷史提交使用 noreply 地址。

35 項單元及整合測試、11 項打包版桌面測試通過，包含 OpenCL。128 個安裝檔內容逐檔驗證相符。跨版本安裝與重啟仍由[任務 09](09-installation-testing.md)追蹤。

## Comments

2026-12-30: 依使用者要求移除按下「更新並重啟」後的確認框。型別檢查與單元測試結果見提交。安裝流程未在打包版實測，留給[任務 09](09-installation-testing.md)。

[返回任務索引](../map.md)
