# macOS 引擎從原始碼編譯

KataGo 沒有發布 macOS 執行檔。Homebrew 的套件只有 Metal 後端，依賴數十個 Homebrew 動態程式庫，預編版本也限定特定 macOS，無法直接放進應用程式。

因此 `pnpm engines:fetch` 在 Apple 晶片的 Mac 上[編譯](../../scripts/build-engines-mac.mjs)與 Windows 相同版本的 KataGo。原始碼和建置工具以 [SHA-256 固定](../../engines/SOURCES.md)，相依程式庫靜態連結，成品只使用系統程式庫。代價是首次準備需要 Xcode Command Line Tools 和數分鐘編譯。

GPU 採上游建議的 Metal，不用 Apple 已停止維護的 OpenCL。CPU 維持 Eigen，讓 GPU 失敗時仍能接手。Metal 沒有調校階段，啟動時可直接預熱。

macOS 安裝檔在本機建置後補進 Release，不使用 GitHub Actions 的 Mac 主機。Intel Mac、Apple 公證與自動更新不在目前範圍。
