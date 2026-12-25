# 23 AI 分析標示棋譜下一手

Type: task
Progress: resolved
Blocked by: 22

## 範圍

開啟 AI 分析時標出原棋譜在目前局面的下一手。

## Answer

研究模式中，AI 分析分頁開啟或即時分析執行時，棋盤以虛線圈標示，分頁內顯示座標。只認載入時主線上的著點，之後的試下不算。停在末手、虛手或偏離主線時沒有盤面標示。實戰中沒有下一手可標。

`pnpm build`、`pnpm test` (37 項) 和開發版桌面測試 (12 項) 通過。打包版與 OpenCL 路徑未測。

## Comments

[返回任務索引](../map.md)
