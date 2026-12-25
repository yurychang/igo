# iGo 隨附的 KataGo 資源

Windows x64 引擎來自 [KataGo v1.19.0](https://github.com/lightvector/KataGo/releases/tag/v1.19.0)。保留各自發行包內的 README、範例設定及相依程式庫。上游授權說明見 [LICENSE.txt](LICENSE.txt)。

| 路徑 | 上游檔案 | 下載檔 SHA-256 |
| --- | --- | --- |
| eigen | katago-v1.19.0-eigen-windows-x64.zip | 8569413978595f8d5f4fa9be9a87fc279e9dd41a498d382dca6b38535a04d7d8 |
| opencl | katago-v1.19.0-opencl-windows-x64.zip | 8feaa326687b3e77e0f41be187c722ba4e71c38d492f8bd40ebaf6679d6d13eb |
| model.bin.gz | [g170e-b20c256x2-s5303129600-d1228401921.bin.gz](https://github.com/lightvector/KataGo/releases/tag/v1.4.5) | 7c8a84ed9ee737e9c7e741a08bf242d63db37b648e7f64942f3a8b1b5101e7c2 |
| human.bin.gz | [b18c384nbt-humanv0.bin.gz](https://github.com/lightvector/KataGo/releases/tag/v1.15.0) | 637746e44f0efe00ad1245a50aa9bbf0716efe364c43965ead97bd6835d84ab5 |

兩個發行包核對了官方發布的雜湊值。模型欄位是本次下載後計算的雜湊值。

iGo 以獨立程序啟動 KataGo，使用 [GTP](https://github.com/lightvector/KataGo/blob/v1.19.0/docs/GTP_Extensions.md) 通訊。共用設定見 igo.cfg，執行時依棋力、時間與搜尋參數覆寫。
