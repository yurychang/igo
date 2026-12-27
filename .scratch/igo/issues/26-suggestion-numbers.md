# 26 建議落點編號在改走其他分支後移除

Type: task
Progress: resolved
Blocked by: 25

## 範圍

點選建議落點自動擺上的棋子才標編號。下一次點選建議落點，或回到上游改走其他分支後移除。沿同一分支前後切換手數時保留。

## Answer

建議手順改由 `Study` 保存。目前節點不在手順末端的上游或下游時即丟棄手順。

`pnpm build`、`pnpm test` (51 項) 和開發版桌面測試 (15 項) 通過。打包版與 OpenCL 路徑未測。

## Comments

[返回任務索引](../map.md)
