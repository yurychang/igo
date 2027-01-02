# 11 授權、簽章和發布決策

Type: decision
Progress: open
Status: needs-info
Blocked by: 08, 09

## 範圍

確認專案授權、第三方與模型隨附文件、簽章安排、版本標籤和發布渠道。

## 驗收條件

記錄負責人決定、安裝驗收結果及候選檔雜湊。發布與推送需另有授權。

## Comments

依使用者決定暫不簽章。[v0.6.2](https://github.com/yurychang/igo/releases/tag/v0.6.2) 已由提交 `76237ee` 發布至 GitHub Releases，標記為 Latest，隨附校驗檔和第三方聲明。Windows x64 安裝檔 SHA-256 為 `4D044B19406B9CB78ABB86BD6A9CF26F115B982BD76C758F2A096978961FED66`。三項附件的大小和雜湊均與本機一致。

打包版自動、手動查詢通過。使用 v0.6.2 更新模組模擬較低版號，實際匿名下載並通過安裝前複驗。未執行安裝。專案授權已依使用者決定採 [MIT](../../../LICENSE)（v0.6.2 產物發布於此決定之前）。

[v0.7.0](https://github.com/yurychang/igo/releases/tag/v0.7.0) 已由提交 `e82952f` 發布至 GitHub Releases (Latest)，維持未簽章，隨附校驗檔和第三方聲明。Windows x64 安裝檔大小為 307,865,813 位元組，SHA-256 為 `E04B57BC18D1ADC1326C7EE8ABB941E0E1BF8CA1ED29EFD2016FF28A796AD4DB`。三項附件大小、GitHub digest 與匿名下載雜湊均與本機一致，打包版自動與手動檢查更新通過。完整第三方及模型條款審查與[安裝驗收](09-installation-testing.md)仍待完成。

[v0.8.2](https://github.com/yurychang/igo/releases/tag/v0.8.2) 依使用者授權由提交 `2ddf3a2` 發布為 Latest，沿用未簽章的 Windows x64 安裝檔。檔案大小為 307,870,049 位元組，SHA-256 為 `7E2F3674A1E8DCE9B991260C8C8164A2B3CC970F9A72F8653AD2BEE696B409E6`。匿名下載三項附件後逐一比對 GitHub digest，結果一致。[驗證紀錄](../../../docs/TESTING.md#v082-發布與驗證紀錄)。

[v0.8.3](https://github.com/yurychang/igo/releases/tag/v0.8.3) 依使用者授權由提交 `bab8593` 發布為 Latest。GitHub Actions 產出的未簽章 Windows x64 安裝檔為 307,871,518 位元組，SHA-256 為 `0870F12440687C03A0B3248686B275E5CC9C07A1742174DFF276B67AC4B2E583`。匿名下載的三項附件與 GitHub digest 均一致，安裝檔也符合隨附校驗檔。[驗證紀錄](../../../docs/TESTING.md#v083-發布與驗證紀錄)。

[v0.9.0](https://github.com/yurychang/igo/releases/tag/v0.9.0) 依使用者授權由提交 `7c625fa` 發布為 Latest。GitHub Actions 產出的未簽章 Windows x64 安裝檔為 307,872,686 位元組，SHA-256 為 `E4509CF0EDA3D0214510AC849767A432FE37239109BC57F4C6730E52B30EEC92`。匿名下載的三項附件與 GitHub digest 均一致，安裝檔也符合隨附校驗檔。[驗證紀錄](../../../docs/TESTING.md#v090-發布與驗證紀錄)。

[v0.11.2](https://github.com/yurychang/igo/releases/tag/v0.11.2) 依使用者授權由提交 `e727b62` 以本機 `release:win --publish` 發布為 Latest。未簽章 Windows x64 安裝檔為 307,873,089 位元組，SHA-256 為 `BA724227D6144C98CCDF0C8E9E874A73FC46B89A4236CAB202C14F40187D0EBC`。54 項單元與整合測試、16 項打包版桌面測試通過，遠端附件的大小與 SHA-256 核對一致。未做匿名下載校驗、安裝與跨版本升級。

[v0.12.0](https://github.com/yurychang/igo/releases/tag/v0.12.0) 依使用者授權由提交 `6589f2e` 以本機 `release:win --publish --bump minor` 發布為 Latest。未簽章 Windows x64 安裝檔為 307,875,210 位元組，SHA-256 為 `BC416D6AA07967D953DE38487970DF5BABB4C634BBFB0DACC6C403836BFA9E5C`。60 項單元與整合測試、17 項打包版桌面測試通過，遠端附件的大小與 SHA-256 核對一致。未做匿名下載校驗、安裝與跨版本升級。

[v0.12.1](https://github.com/yurychang/igo/releases/tag/v0.12.1) 依使用者授權由提交 `6ed78e5` 以本機 `release:win --publish --bump patch --skip-e2e` 發布為 Latest。未簽章 Windows x64 安裝檔為 307,875,537 位元組，SHA-256 為 `6425257C3ADA8C77A81D14ADAEBBE9D494AF8473C908B68A8B2246742E73AA01`。60 項單元與整合測試通過，遠端附件的大小與 SHA-256 核對一致。本機依使用者要求略過打包版桌面測試; 先前一次嘗試中有擷取畫面逾時 (時好時壞，原因未查明)。推送標籤後的 [GitHub Actions 執行](https://github.com/yurychang/igo/actions/runs/52955496829)通過，含 17 項打包版桌面測試。未做匿名下載校驗、安裝與跨版本升級。

[v0.12.2](https://github.com/yurychang/igo/releases/tag/v0.12.2) 依使用者授權由提交 `f21212b` 推送標籤，經 [Release Windows](https://github.com/yurychang/igo/actions/runs/53329730479) 發布為 Latest。未簽章 Windows x64 安裝檔為 307,875,819 位元組，SHA-256 為 `88A4AE846857613261B0818E78BB1A23645894AAC37EDFDE0AC187A9B9B42C95`。59 項單元與整合測試通過、1 項效能基準於 CI 略過，17 項打包版桌面測試通過。匿名下載安裝檔比對 SHA-256 相符。未做安裝與跨版本升級。

[v0.13.0](https://github.com/yurychang/igo/releases/tag/v0.13.0) 依使用者授權由提交 `ca7eacf` 推送標籤，經 [Release Windows](https://github.com/yurychang/igo/actions/runs/53350190572) 發布為 Latest，再由本機 Mac 以 `release.mjs publish` 補上首個 macOS 安裝檔。未簽章 Windows x64 安裝檔為 307,877,383 位元組，SHA-256 為 `79E66D55A2D8068F1BC05F9E3EEB938AB05FB89F1758D37C89B5EDB2C9B59B87`。未公證 macOS arm64 DMG 為 317,227,609 位元組，SHA-256 為 `46453BE2AB94E3FAA115C86E57D0C2DA0B05F1D1729318D2A0900E66615C49D5`。兩個平台各通過 61 項單元與整合測試 (各略過 1 項) 與 17 項打包版桌面測試。匿名下載五項附件，SHA-256 均與 GitHub digest 相符。未做 Windows 安裝與跨版本升級，也未驗證 macOS 下載後首次開啟的放行步驟。

待驗收項目仍包含完整第三方與模型條款審查、安裝及跨版本升級測試。

[返回任務索引](../map.md)
