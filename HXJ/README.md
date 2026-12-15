# HXJ｜黄小娟 · 产品与 Web

负责人为黄小娟。当前工作台源码、测试和运行说明见 [Qizhi_AI_Operations](Qizhi_AI_Operations/README.md)。`patches/` 保留早期前端联调记录，无需重复应用。

## 本机运行

安装 Node.js 24 后，进入 `Qizhi_AI_Operations` 并双击 `启动齐志工作台.cmd`。也可在本目录执行以下命令。

```powershell
cd Qizhi_AI_Operations
npm ci
npm --prefix frontend ci
npm test
npm run build
node backend/src/local.mjs
```

打开[工作台](http://127.0.0.1:5173/)，在[系统配置](http://127.0.0.1:5173/settings)测试 Mock 模型。在[公益选题](http://127.0.0.1:5173/topics)和[运营报告](http://127.0.0.1:5173/analytics)生成并审核记录。配置页面限本机启动器使用。外部模型、远程部署和正式发布仍待验证。

## 入库说明与缺口

- 未入库：`.edge-qa/`（浏览器 QA 配置）、`frontend/node_modules/`、`frontend/dist/`、嵌套 `.git/`。
- 原型 README 引用的 `screenshots/*.png` 未随交接包提供，暂缺。
- 首周交付压缩包未入库，内容与本目录源码重复。
