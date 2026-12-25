# Windows 發布流程

## 建置

1. 核對 [package.json](../package.json) 的版本、[版本紀錄](../CHANGELOG.md)和 Git 基準。依 [README](../README.md) 安裝相依套件並準備 [KataGo 資源](../engines/SOURCES.md)。
2. 關閉要被重建的程式，執行 `pnpm test` 和 `pnpm package:win`。任一步失敗先排除錯誤。打包會檢查必要檔案及模型 SHA-256，並以 electron-builder 產生 NSIS 和 win-unpacked。指令不會上傳。
3. 依[測試指南](TESTING.md)驗證打包版與安裝流程。保留安裝版和免安裝版各自的測試結果。

## 校驗與保存

以下 PowerShell 指令檢查免安裝版引擎並為當前版本產生校驗檔。重新建置或簽章後應重新計算。

```powershell
node verify-engines.mjs release/windows/win-unpacked/resources/engines
if ($LASTEXITCODE -ne 0) { throw '引擎驗證失敗' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$file = Get-Item "release/windows/iGo-Setup-$version-x64.exe"
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash
"$hash  $($file.Name)" | Set-Content -Encoding ascii -LiteralPath "$($file.FullName).sha256"
```

本機 v0.6.0 未簽章安裝檔為 302,081,304 位元組。此次產物 SHA-256 為 `EFF3E7D0E902597F76E42AD97F66E0BDAE631DC8ACBA221DF0EC50DD0640F9E0`。

## 升級與復原

- 關閉 iGo 後，將整個 `%APPDATA%\iGo 圍棋` 複製到獨立的版本化備份目錄。另存外部 SGF 和前版程式。SQLite 使用 WAL，備份要包含尚存的附屬檔案。
- 在隔離環境重現升級。若失敗，先保存失敗現場，使用前版程式和升級前的資料副本驗證復原。不要直接用舊程式寫入唯一的新資料庫。
- 安裝設定預期移除時保留使用者資料，實測狀態以[驗收矩陣](TESTING.md)為準。

## 發布前決策

核對[第三方清單](../THIRD_PARTY_NOTICES.md)、專案授權、簽章需求與驗收缺口。將產物來源、校驗值及發布決定記入[任務 11](../.scratch/igo/issues/11-release-readiness.md)。標籤應指向可追溯的原始碼版本。建立標籤、推送或對外發布依使用者授權執行。
