# HXJ｜黄小娟 · 产品与 Web

负责人：黄小娟。本目录存放首周 Web 产品原型交付及后续前端改动。

## 内容

- `Qizhi_AI_Operations/`：可运行 Web 原型，共 9 个页面（运营总览、数据看板、账号管理、运营日历、公益案例库、AI 分析与选题、发布与验证、传播效果分析、数据导入）。当前源码为已应用 V0.2 联调与 V0.3 网页改进后的工作树快照。
- `patches/`：V0.2 前端联调补丁、V0.3 网页改进补丁、SHA256 与说明，保留改动来源，便于回溯。源码目录已包含这些改动，补丁无需重复应用。

## 运行

```powershell
cd Qizhi_AI_Operations\frontend
npm ci
npm run dev
npm test
npm run build
```

## 入库说明与缺口

- 未入库：`.edge-qa/`（浏览器 QA 配置）、`frontend/node_modules/`、`frontend/dist/`、嵌套 `.git/`。
- 原型 README 引用的 `screenshots/*.png` 未随交接包提供，暂缺。
- 首周交付压缩包未入库，内容与本目录源码重复。
