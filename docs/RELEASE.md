# 發布流程

## 自動化發布 (GitHub Actions)

[.github/workflows/release.yml](../.github/workflows/release.yml) 在 `windows-latest` 上執行完整的 Windows 建置、驗證與發布流程，與本機腳本共用同一套邏輯 ([scripts/release.mjs](../scripts/release.mjs))。

### 觸發方式

1. 更新 [package.json](../package.json) 版本號與 [CHANGELOG.md](../CHANGELOG.md) 對應的 `## [vX.Y.Z]` 區段並提交。
2. 推送格式為 `vX.Y.Z` 的標籤 (例如 `git tag v0.7.1 && git push origin v0.7.1`)，或至 GitHub Actions 手動執行 **Release Windows** (`workflow_dispatch`)。
3. 手動觸發提供兩個可選演練開關 (預設皆為關閉):
   - `draft`: 建立為草稿而不設為 Latest。
   - `skip_publish`: 僅執行建置、測試與校驗，不上傳 GitHub Release。仍會核對安裝檔並印出發布說明。

### 自動執行關卡

任一關卡失敗會立即中止，不會建立或修改 GitHub Release:

1. 安裝依賴 (`pnpm install --frozen-lockfile`) 並依 [engines/SOURCES.md](../engines/SOURCES.md) 快取或下載校驗 KataGo 資源 ([scripts/fetch-engines.mjs](../scripts/fetch-engines.mjs))。
2. 核對標籤與 `package.json` 版本一致，確認 `CHANGELOG.md` 存在該版本區段。
3. 執行單元與整合測試 (`pnpm test`)。
4. 執行 `pnpm package:win` (驗證引擎與模型 SHA-256、TypeScript/Vite 建置、electron-builder 產生 NSIS 與 `win-unpacked`)。
5. 執行 `pnpm release:verify` (複驗打包版引擎與授權檔、核對安裝檔大小不超過 1 GiB、產生 `.sha256`、`THIRD-PARTY-NOTICES.txt` 與 `RELEASE-NOTES.md`)。
6. 以打包版 `win-unpacked/iGo.exe` 執行 Playwright E2E 測試 (CPU 模式；失敗時自動上傳 `test-results` 供排查)。
7. 驗證全數通過後發布至 GitHub Releases 為 **Latest 正式版** (若同標籤已有正式版會直接拒絕覆蓋，修正問題須遞增版本號)，並透過 GitHub REST API 複驗 `releases/tags/v<版本>`、`releases/latest` 與安裝檔 SHA-256 digest。

## 補上 macOS 安裝檔

macOS 版不使用 GitHub Actions，在 Apple 晶片的 Mac 本機建置。Windows 正式版發布後，於該標籤的提交執行:

```sh
git fetch --tags
git switch --detach v<版本>
pnpm release:mac --publish
```

腳本依序執行單元測試、打包、引擎與簽章校驗、打包版 E2E，通過後把 DMG 與 `.sha256` 補進同一個 Release，並更新發布說明。以下情況會在建置前中止: 工作目錄有未提交變更、該版本尚無 Windows 正式版、已有 macOS 安裝檔，或目前提交與標籤不同。

更新程式要求最新正式版必須附有 Windows 安裝檔，因此一律先發布 Windows 版。macOS 的 `--publish` 不可搭配 `--bump` 或 `--draft`。

## 本機建置與共用腳本

本機與 CI 共用同一套腳本，關閉執行中的 iGo 後即可在專案根目錄執行:

| 指令 | 用途 |
| --- | --- |
| `pnpm engines:fetch` | 依 [engines/SOURCES.md](../engines/SOURCES.md) 自動補齊並校驗 KataGo 執行檔與模型 |
| `pnpm release:prepare` | 核對 `package.json` 版本格式與 `CHANGELOG.md` 區段 |
| `pnpm package:win` | 驗證資源、建置並打包 NSIS 安裝檔與 `win-unpacked` (`--publish never`) |
| `pnpm package:mac` | 在 Apple 晶片的 Mac 驗證資源、建置並打包 DMG 與 `iGo 圍棋.app` (`--publish never`) |
| `pnpm release:verify` | 複驗目前平台的打包版引擎、授權檔與簽章，並產生 `.sha256`、`THIRD-PARTY-NOTICES.txt` 與 `RELEASE-NOTES.md` |
| `pnpm release:win`、`pnpm release:mac` | 在對應系統的本機依序執行上述完整建置、單元測試、校驗與打包版 E2E (預設不上傳) |

Windows 若要在驗證通過後直接由本機透過 `gh` CLI 發布，可執行 `pnpm release:win --publish` (加上 `--draft` 則建立草稿)。本機發布會檢查 Git 工作目錄是否乾淨，並核對遠端 Release 附件與 SHA-256 digest。依[測試指南](TESTING.md)保留安裝版與 GPU OpenCL 實測紀錄。

### 自動升版

`pnpm release:win --publish --bump minor` 會升版、建置驗證、提交、推送目前分支並發布。執行前先在 `CHANGELOG.md` 的 `## 未發布` 區段寫好內容，工作目錄需乾淨。

| 參數 | 作用 |
| --- | --- |
| `--bump patch\|minor\|major` | 更新 `package.json` 版本，將「未發布」改為新版區段。發布正式版時一併更新 `README.md` 版號。建置或測試失敗會還原檔案，全部通過才提交 |
| `--no-test` | 單元測試與打包版 E2E 都不跑 |
| `--skip-test` | 只跳過單元測試 |
| `--skip-e2e` | 只跳過打包版 E2E |

本機發布會建立標籤並觸發 GitHub Actions。CI 照常建置與測試，同版本已是正式版時略過發布步驟。使用 `--skip-e2e` 發布後，仍要查看 CI 的打包版 E2E 結果。

不加 `--publish` 時只升版、建置並在本機提交，不推送。加上 `--publish` 時，版本已有正式版會在建置前就停止。

## 校驗與保存

`pnpm release:verify` 會自動產生以下校驗結果；若重新建置或簽章應重新執行。手動 PowerShell 校驗指令如下:

```powershell
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
node verify-engines.mjs "release/windows/$version/win-unpacked/resources/engines"
if ($LASTEXITCODE -ne 0) { throw '引擎驗證失敗' }
$file = Get-Item "release/windows/$version/iGo-Setup-$version-x64.exe"
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash
"$hash  $($file.Name)" | Set-Content -Encoding ascii -LiteralPath "$($file.FullName).sha256"
```

[v0.7.0 正式版](https://github.com/yurychang/igo/releases/tag/v0.7.0) 對應提交 `e82952f`。未簽章安裝檔為 307,865,813 位元組。SHA-256 為 `E04B57BC18D1ADC1326C7EE8ABB941E0E1BF8CA1ED29EFD2016FF28A796AD4DB`。

[v0.6.2 正式版](https://github.com/yurychang/igo/releases/tag/v0.6.2) 對應提交 `76237ee`。未簽章安裝檔為 306,837,367 位元組。SHA-256 為 `4D044B19406B9CB78ABB86BD6A9CF26F115B982BD76C758F2A096978961FED66`。

本機 v0.6.1 未簽章安裝檔為 302,085,193 位元組。SHA-256 為 `62D378DB09CAAEFA35CF24C077EB2A9D7822EFDBDECAD2FABEE4FDDF2CB763A8`。

本機 v0.6.0 未簽章安裝檔為 302,081,304 位元組。此次產物 SHA-256 為 `EFF3E7D0E902597F76E42AD97F66E0BDAE631DC8ACBA221DF0EC50DD0640F9E0`。

## 發布後驗證

v0.6.2 以 GitHub CLI 建立草稿、上傳安裝檔、`.sha256` 和 `THIRD-PARTY-NOTICES.txt`，核對後發布。使用者端更新不需要 GitHub CLI。

1. `gh release view v<版本> --json isDraft,assets` 核對狀態、附件名稱與大小。
2. 未登入狀態下載安裝檔，比對 SHA-256。
3. 用打包版手動檢查更新。
4. 更新 README 下載連結、版本紀錄與[任務 11](../.scratch/igo/issues/11-release-readiness.md)。

## 公開更新來源

自 v0.6.1 起，打包輸出位於 `release/windows/<版本>/`。v0.6.2 直接透過匿名 HTTPS 讀取 yurychang/igo 的最新正式 Release。打包與 Git 提交均不發布版本。

1. 取得發布授權後，核對要發布的提交、package.json 版本及安裝檔版本。建立對應的 GitHub Release 草稿，標籤使用 `v主版.次版.修訂版`。
2. 上傳 `iGo-Setup-<版本>-x64.exe`，核對 GitHub 的 asset digest 和本機 SHA-256。更新程式僅下載大小不超過 1 GiB 且有 SHA-256 的完整安裝檔。未使用 latest.yml 或差分更新。
3. 確認資料與升級測試後才發布為 Latest 正式版。既有版本只接受更高版本，修復問題請增加版本號。限制可發布此儲存庫 Release 的帳號。摘要驗證無法取代發行者簽章。

參考 [GitHub 取得最新正式版](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)與[發行附件 API](https://docs.github.com/en/rest/releases/assets#get-a-release-asset)。

## 升級與復原

- 關閉 iGo 後，依[備份說明](BACKUP.md)將整個 `%APPDATA%\igo-desktop` 複製到獨立的版本化備份目錄。另存外部 SGF 和前版程式。SQLite 使用 WAL，備份要包含尚存的附屬檔案。
- 在隔離環境重現升級。若失敗，先保存失敗現場，使用前版程式和升級前的資料副本驗證復原。不要直接用舊程式寫入唯一的新資料庫。
- 安裝設定預期移除時保留使用者資料，實測狀態以[驗收矩陣](TESTING.md)為準。

## 發布前決策

核對[第三方清單](../THIRD_PARTY_NOTICES.md)、專案授權、簽章需求與驗收缺口。將產物來源、校驗值及發布決定記入[任務 11](../.scratch/igo/issues/11-release-readiness.md)。標籤應指向可追溯的原始碼版本。建立標籤、推送或對外發布依使用者授權執行。
