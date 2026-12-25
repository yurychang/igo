# 06 GPU 加速與程序管理

Type: delivery
Progress: resolved
Blocked by: none

## 範圍

四種 AI 功能共用內建引擎偏好，GPU 失敗時可改用 CPU。

## Answer

src/engine.test.ts 覆蓋缺少 OpenCL 的備援。桌面測試驗證復盤、恢復分析與死子判定。

可查基準 `291b833`。詳見[測試紀錄](../../../docs/TESTING.md)。

## Comments

[返回任務索引](../map.md)
