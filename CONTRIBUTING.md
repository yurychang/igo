# 參與貢獻

歡迎回報問題和提出 Pull Request。安全漏洞請依[安全政策](SECURITY.md)私密回報。

## 回報與提案

以 [GitHub Issues](https://github.com/yurychang/igo/issues) 的範本回報錯誤或提出功能。較大的改動請先開 Issue 討論範圍。維護者的任務追蹤放在 [.scratch/igo](.scratch/igo/map.md)，外部貢獻者不需要修改。

## 開發環境

需要 Windows x64 或 Apple 晶片的 Mac、Node.js 24 和 pnpm 12。macOS 另需 Xcode Command Line Tools。KataGo 引擎與模型不在版本庫中，請依[資源清單](engines/SOURCES.md)下載核對，放置方式見 [README 的開發章節](README.md#開發)。

```powershell
pnpm install --frozen-lockfile
pnpm start
```

## 送出 Pull Request

1. 從 `main` 建立分支，一個 PR 處理一件事。
2. 行為變更需補測試，並更新受影響的使用文件。用語依[術語表](GLOSSARY.md)，架構決定見[架構說明](docs/ARCHITECTURE.md)。
3. 依[測試指南](docs/TESTING.md)執行檢查，在 PR 寫明執行了什麼、結果如何、哪些沒有驗證。
4. 依[審查準則](CODING_STANDARDS.md)自我檢查。
5. 不要提交引擎、模型、建置產物、資料庫或任何密鑰。新增依賴時更新[第三方清單](THIRD_PARTY_NOTICES.md)。

提交的貢獻以本專案的 [MIT 授權](LICENSE)釋出。
