# 西游牧场（原型 v0.1）

无战斗摆位肉鸽经营：每天三选一放进牧场，相邻单位自动互动产出香火，每难末日上贡，缴不起即取经失败。当前为第一章（9 难）。
设定与数值依据 Cursor Canvas《西游版「猫神牧场」游戏规划》。

线上试玩：https://muhuo7510-ux.github.io/xiyou-ranch/

仓库：https://github.com/muhuo7510-ux/xiyou-ranch

## 运行
```bash
npm install
npm run dev            # 开发服务 http://localhost:5173
npm run build          # 多文件站点 → web-build/
bash scripts/release.sh   # 单文件 → release/xiyou-ranch.html（双击即可玩）
bash scripts/serve.sh     # 构建并后台常驻静态服务 :5173
npm test               # 引擎单元测试（vitest）
npm run sim 200        # 机器人批量模拟通关率
node scripts/e2e.mjs   # 无头 Chrome 真点击通关一局并截图 → shots/
node scripts/e2e-lose.mjs  # 失败/重开路径
```
> 输出目录刻意叫 web-build，不用 dist/build/out（盒子会清理这些名字）。

GitHub Pages 由 `gh-pages` 分支托管（当前登录的 `gh` 令牌没有 `workflow` 权限，无法使用 Actions 部署）。发布新版本：

```bash
bash scripts/deploy-pages.sh
```

构建时会把 Vite `base` 设为 `/xiyou-ranch/`。本地 `npm run dev` 与单文件 html 仍用相对路径 `./`。


## 结构（为移植微信小游戏准备）
- `src/core/`：**规则层**，纯 TS、无 DOM。`data.ts` 全部数据/数值；`engine.ts` 状态与结算；`bot.ts` 模拟机器人；`rng.ts` 带种子随机。
  状态是普通 JSON 对象，动作函数返回事件列表（`Ev[]`）给表现层播放。
- `src/ui/`：**渲染层**（DOM），只调用 engine 接口。移植 Cocos/微信时只需重写这一层。
