# 資料備份與復原

[操作指南](USER_GUIDE.md) · [疑難排解](KNOWN_ISSUES.md)

## 資料位置

Windows 安裝版和 `win-unpacked` 打包版使用 `%APPDATA%\igo-desktop`。在檔案總管的網址列貼上即可開啟。macOS 使用 `~/Library/Application Support/igo-desktop`，在 Finder 按 ⇧⌘G 貼上即可開啟。

| 路徑 | 內容 |
| --- | --- |
| `igo.sqlite`、`igo.sqlite-wal`、`igo.sqlite-shm` | 棋譜庫、可續弈的實戰、復盤結果與快取 |
| `Local Storage` | 主題、音效、座標、運算引擎等偏好 |
| `katago` | 自訂引擎與模型路徑（`paths.json`）及引擎工作檔 |
| `updates` | 下載的安裝檔，不需備份 |

以 `pnpm preview:win` 產生的預覽版使用另一個資料夾 `%APPDATA%\iGo 圍棋`，兩者的資料不互通。

另存到其他位置的 SGF，以及自訂的引擎和模型檔案，不在上述資料夾內，需另外備份。

## 備份

1. 關閉 iGo。
2. 將整個 `%APPDATA%\igo-desktop` 複製到其他位置。資料夾名稱加上日期和版本。

在 PowerShell 執行下列指令，會在「文件」建立一份副本。

```powershell
$target = Join-Path ([Environment]::GetFolderPath('MyDocuments')) "iGo-backup-$(Get-Date -Format yyyyMMdd-HHmmss)"
Copy-Item -Recurse -LiteralPath "$env:APPDATA\igo-desktop" -Destination $target
```

macOS 在「終端機」執行:

```sh
cp -R "$HOME/Library/Application Support/igo-desktop" "$HOME/Documents/iGo-backup-$(date +%Y%m%d-%H%M%S)"
```

三個 `igo.sqlite` 檔案要一起保存，只複製主檔可能遺失最近的棋局。

## 復原

1. 關閉 iGo。
2. 將現有的資料夾 (Windows 為 `%APPDATA%\igo-desktop`) 改名保留。
3. 把備份資料夾複製回原位置並命名為 `igo-desktop`。
4. 開啟 iGo，在棋譜庫核對棋局和可續弈紀錄。

較舊版本不保證能讀取新版寫入的資料。退回舊版時使用升級前的備份。
