# 原生引擎與應用程式分開封裝

v0.6.0 的 Windows 發行版需要離線啟動 KataGo 並載入相鄰的 DLL、設定和模型。[打包設定](../../electron-builder.yml)將前端、主程序和 preload 打入 app.asar，以 extraResources 將引擎放在 resources/engines。開發版和舊預覽版仍在應用程式目錄下找 engines。

這使原生程序能直接讀取模型，也讓安裝檔包含兩套後端和模型，增加發行體積。大型檔案不進 Git。重新建置要依[來源清單](../../engines/SOURCES.md)備齊資源。新增主程序模組時須核對封裝檔案清單，並用打包版測試。macOS 仍需另選可執行檔和打包設定。
