# 第三方元件與來源

這份清單依 v0.6.2 本機套件及[鎖定檔](pnpm-lock.yaml)整理，供發布前盤點。完整隨附聲明與模型條款仍待[發布審核](.scratch/igo/issues/11-release-readiness.md)。iGo 自有程式碼採 [MIT 授權](LICENSE)，下列元件依各自條款。

## 執行與介面

| 元件 | 本機版本 | 宣告與查核位置 |
| --- | --- | --- |
| Electron | 42.11.18 | MIT。免安裝版根目錄與 macOS App 的 `Contents/Resources` 有 LICENSE.electron.txt 和 LICENSES.chromium.html |
| React、React DOM | 19.3.1 | MIT。各套件 LICENSE |
| Zustand | 5.1.1 | MIT。套件 LICENSE |
| Lucide React | 0.560.0 | ISC。套件 LICENSE 另列 Feather 部分的 MIT 聲明 |
| Tailwind CSS | 4.3.5 | MIT。建置時產生樣式 |
| KataGo | 1.19.0 | 見[上游授權及例外](engines/LICENSE.txt)與[兩個 Windows 發行包來源](engines/SOURCES.md) |
| 一般與人類棋風模型 | g170e b20、b18c384nbt-humanv0 | [下載版本與校驗值](engines/SOURCES.md)，各模型分發條款待確認 |

macOS 引擎由 iGo 從原始碼編譯，靜態連結下列元件，授權文字隨附於 App 內 `engines/eigen/licenses` 與 `engines/metal/licenses`。

| 元件 | 版本 | 授權 |
| --- | --- | --- |
| Eigen | 5.0.1 | MPL-2.0 (CPU 引擎) |
| Abseil | 20260817.0 | Apache-2.0 (Metal 引擎) |
| Protocol Buffers | 37.1 | BSD-3-Clause (Metal 引擎) |
| katagocoreml | 隨 KataGo 1.19.0 | 見隨附 LICENSE 與 NOTICE (Metal 引擎) |

## 建置與測試

Vite 7.3.8、electron-builder 26.18.0 與 Vitest 4.1.12 的套件宣告為 MIT。TypeScript 5.9.3 與 Playwright Test 1.66.1 的套件宣告為 Apache-2.0。完整開發依賴見 [package.json](package.json)。

發布前逐一比對實際分發內容，包含打入前端的程式碼、原生 DLL、模型及安裝工具附帶元件。核對各版本著作權和授權原文、確認所需文件已包含在產物中，記錄尚未確認的項目。[v0.6.2 正式版](https://github.com/yurychang/igo/releases/tag/v0.6.2)以獨立附件 `THIRD-PARTY-NOTICES.txt` 提供 React、React DOM、Zustand、Lucide React、Tailwind CSS 及 KataGo 的聲明。本清單未打包進安裝檔，附件也未涵蓋模型條款。v0.6.2 產物早於 MIT 授權決定，未內含 iGo 的 LICENSE。
