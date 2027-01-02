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

## macOS arm64 建置來源

KataGo 沒有發布 macOS 執行檔，`pnpm engines:fetch` 在 Apple 晶片的 Mac 上改為下載以下原始碼，核對 SHA-256 後編譯至 `engines/eigen/` (CPU) 與 `engines/metal/` (GPU)。模型與 Windows 相同。相依程式庫為靜態連結，授權文字放在各引擎目錄的 `licenses/`。CMake、Ninja 與 pkgconf 只用於建置，不隨附。

| 名稱 | 上游檔案 | 下載檔 SHA-256 |
| --- | --- | --- |
| katago | https://github.com/lightvector/KataGo/archive/refs/tags/v1.19.0.tar.gz | f3f4529fa70a962805bb4e4de544bc447619ea753dfd142b88dc705387c1090b |
| eigen | https://gitlab.com/libeigen/eigen/-/archive/5.0.1/eigen-5.0.1.tar.gz | e9c326dc8c05cd1e044c71f30f1b2e34a6161a3b6ecf445d56b53ff1669e3dec |
| abseil | https://github.com/abseil/abseil-cpp/releases/download/20260817.0/abseil-cpp-20260817.0.tar.gz | f7e05179df39c45434cad433f5783840bb3788ef322976f9138bc6b72b3a107d |
| protobuf | https://github.com/protocolbuffers/protobuf/releases/download/v37.1/protobuf-37.1.tar.gz | 860ce50b453364b758cec7edd13d9adbb999e00eca5a535bc5bbe5c0d2e7cb61 |
| pkgconf | https://distfiles.ariadne.space/pkgconf/pkgconf-3.0.12.tar.xz | 0f97be8a3e716e5fb8b9269dc66585a5904a51e85086c160d37d4d5f7cd1c2df |
| cmake | https://github.com/Kitware/CMake/releases/download/v4.5.2/cmake-4.5.2-macos-universal.tar.gz | 55d0cc30ab949dfa074a84cce5b90b45554ed035e032cd6470bc8dae09e86778 |
| ninja | https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-mac.zip | c99048673aa765960a99cf10c6ddb9f1fad506099ff0a0e137ad8960a88f321b |
