# PHASE 1-A/B · 真实装载验证报告（v1.2 · 含两轮重启排障与根因定案）

日期：2026-12-05
授权：用户明确授权改动 `profiles/desktop` 做真实装载验证
范围：**只做 PHASE 1 集成 MVP**（侧栏一行 + 同 id 主面板），不实现任何业务功能
结论：**用户两次重启后侧栏仍未出现；v1.2 已从随包运行时源码定位并修复真正根因（Client plugin 的 `inject` 写成函数，导致 guard 拒绝 `ctx.slots`），27 项离线验证全 PASS；运行时渲染待第三次重启确认，不得报为完成**

> v1.1 变更：见 §8。首次重启（17:46:28）实证了「配置层完全正确但浏览器侧未注册」，
> 当时推断根因为 `dsh.client.inject` 悬空依赖 —— **该推断在 v1.2 被推翻**，见 §9.1。
>
> v1.2 变更：见 §9。用户回贴 `cordis_inspect what:"client"` 的编译期 slot 目录，
> 据此从 `app.asar` 只读提取 Cordis / client-runner 源码，逐行证实根因与修复形态。

---

## 1. 本机环境（实测，非推测）

| 项 | 实测值 |
|---|---|
| 形态 / 版本 | DeepSeek Harness **Desktop (Electron) 0.2.2-rc.5** |
| 运行时 | Node 24.21.0 / pnpm 11.28.5（内置）；系统另有 Node 22.22.2 |
| DSH_HOME | `C:\Users\Andy\.dsh` |
| 目标 profile | `profiles/desktop`，原有 **18 个 bundle** |
| Desktop CLI | `resources/runtime/cli/bin/dsh.cmd`（`ELECTRON_RUN_AS_NODE=1` + `--expose-internals`） |
| CLI 限制 | `--dump-config` / boot 类命令报 `profile "desktop" is managed exclusively by the Electron application`；但 `dsh plugin --profile desktop why/add/...`（pnpm 转发）可用 |

## 2. 装载机制勘察结论（全部来自本机一手文件 / 官方 asar 源码）

| # | 结论 | 依据 |
|---|---|---|
| 1 | 配置树由 `package.json` 的 `dsh.profile.bundles` 依序叠加每个 bundle 的 `cordis.patch.yml`，再叠加 profile 自己的 `cordis.patch.yml` | `cordis.yml` 注释 + `@deepseek-ai/dsh-app-boot/lib/index.js` 的 `loadProfileDirectory()` |
| 2 | **profile 的 `cordis.patch.yml` 不含任何 `insert:` 条目**（实测计数 0），它只是用户 config override | 本地实测 |
| 3 | 因此装载新 bundle **不需要改动** `cordis.patch.yml` —— 该文件是 GBK/ANSI 编码，文本重写会破坏用户个人配置，已明确规避 | 本地实测 |
| 4 | `loadProfileDirectory()` **不读取 `pnpm-lock.yaml`**（源码中 `pnpm-lock` / `lockfile` 关键词计数均为 0） | `dsh-app-boot/lib/index.js` |
| 5 | bundle 最小形态 = `package.json`（`dsh.bundle.patch` + `dsh.client`）+ `cordis.patch.yml`（`insert`）+ `lib/index.js`（ESM `apply/inject/name`）+ `lib/client.js`（`window.__ModuleLoader__.load`） | `dsh-prompt` / `dsh-english-studio` / `fund-market-dashboard` 三个运行中 bundle |
| 6 | 本地 `link:` + Junction 挂载是现成支持的安装方式 | `fund-market-dashboard`、`dsh-english-studio` |
| 7 | Desktop 在 `main()` 中**启动时一次性** `loadProfileDirectory()`；`installOperationDiagnostics` 只把插件操作记录经 IPC 发给 Electron 做诊断，**不触发重载** | `dsh-desktop-host/lib/index.js` |
| 8 | `sidebar.panellist` 需 `id/order/label`（thunk），`main` 需 `key`，且 `id === key` | `docs/SLOT_CONTRACT.md` + 第三方 bundle 源码交叉验证 |

## 3. 实际改动清单（可逐项核对）

### 3.1 工作区新增（不碰 DSH 安装目录）

`dsh-productivity-hub/` 共 6 个文件：

| 文件 | 说明 |
|---|---|
| `package.json` | `dsh.bundle.patch` + **最简 `dsh.client: { platform: "web" }`**（v1.1 去掉悬空 `inject` / `immediately`）+ `engines.dsh >=0.2.0-rc.2` |
| `cordis.patch.yml` | 单条 `insert`，id/name 均为 `dsh-productivity-hub` |
| `lib/index.js` | Host entry，ESM 导出 `apply` / `inject` / `name`（MVP 空实现） |
| `lib/client.js` | Client entry，注册 `sidebar.panellist`（id = `dsh-productivity-hub`, **order 100**, 图标 `PH`）与 `main`（同 key） |
| `icon.svg` | 侧栏图标占位 |
| `README.md` | 用途、契约、未实现范围、回滚步骤 |

Client JS 为**纯 ASCII**（中文全部 `\uXXXX` 转义），避免编码问题。

### 3.2 DSH Desktop profile（用户已授权）

| 路径 | 改动 | 备注 |
|---|---|---|
| `profiles/desktop/package.json` | `dependencies` 增 `dsh-productivity-hub: link:<工作区路径>`；`dsh.profile.bundles` 末尾追加同名项（18 → 19） | **精确 diff：4 行新增 / 2 行删除**，删除行仅为给前一补逗号 |
| `profiles/desktop/node_modules/dsh-productivity-hub` | 新建 **Junction** 指向工作区 bundle 目录 | 与现有 `fund-market-dashboard` 同形态 |
| `profiles/desktop/cordis.patch.yml` | **未改动** | GBK 编码，含用户个人配置 |
| `profiles/desktop/cordis.yml` | **未改动** | |
| `profiles/desktop/pnpm-lock.yaml` | **未改动** | 见 §6 已知差异 |

### 3.3 备份（改动前）

`backups/desktop-profile-20261205-171557/`：`package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`、`README.txt`。

## 4. 验证结果

| # | 验证 | 方法 | 结果 |
|---|---|---|---|
| 1 | Host / Client JS 语法 | `node --check`（Node 22.22.2） | **PASS** |
| 2 | `package.json` 合法且差异受控 | JSON 解析 + unified diff 断言 | **PASS**（bundles 18→19，仅 2 处语义改动） |
| 3 | bundle 文件可经 Junction 读到 | `Test-Path` 逐文件校验 5 个文件 | **PASS** |
| 4 | Client entry 注册逻辑 | Node `vm` 模拟 `window.__ModuleLoader__` + `require('react')` stub，执行 `inject(ctx)`，**21 项断言全 PASS**：两次 `slots.inject`、两次 `slots.register`、参数正确、`sidebar id === main key`、两个组件均可渲染 | **PASS** |
| 5 | 配置树组装 | 隔离临时 profile + 官方 `dsh --profile verify --dump-config`，输出含 `- id: dsh-productivity-hub` | **PASS** |
| 6 | 完整 desktop 形状配置不被跳过 | 隔离镜像（byte-copy 用户配置 + 只挂本 bundle）+ `--dump-config`，组装出 `# == dsh-productivity-hub / - id: ... / config: {}` 且**本 bundle 未出现在 skipped 列表** | **PASS** |
| 7 | **运行时渲染** | 需真实 DSH 窗口重启后观察侧栏行与主面板 | **未执行 —— 不得报为完成** |

> 验证 5 / 6 全程在 `%TEMP%\dsh-verify-home` 的隔离 profile 中进行，**没有再改动用户正在运行的 desktop profile**。

## 5. 为什么还差一步

`dsh-desktop-host` 的 `main()` 在启动时一次性加载 profile 配置树，本机源码未见文件 watcher；运行中的 Electron 实例不会自动感知 `package.json` 变化。要让新 bundle 真正注册到浏览器侧，必须**重启一次 DSH Desktop**（Host 重新 `loadProfileDirectory`，再由 `dsh-client-modules` 投递 `lib/client.js`）。

本轮**没有擅自结束用户正在运行的 7 个 DSH 进程**——那可能丢失未保存的会话。

### 重启后的预期表现

1. 左侧栏多出一行蓝底白字 / 浅蓝底蓝字的 `PH` 图标，label `Productivity Hub`（order 100，与官方示例一致，排在可见区）；
2. 点击该行，中心区显示 `DSH Productivity Hub / PHASE 1 · Integration MVP · v0.1.0` 面板，列出 `sidebar.panellist 注册成功`、`main keyed slot 注册成功`、`Client Module 已由宿主投递`；
3. 面板颜色跟随宿主 `--dsw-alias-*` 语义 token，light / dark / system 均可用。

### 重启后仍需完成的验证（PHASE 1-B）

- 侧栏行出现且可点击
- 主面板渲染、无关键 console 错误
- 不影响既有 18 个插件与 DSH 既有功能
- 三种主题模式渲染
- 记录实测结果并截图归档

## 6. 已知差异与边界

| 项 | 状态 | 影响 |
|---|---|---|
| `pnpm-lock.yaml` 未同步新 `link:` 依赖 | 有意保留 | `loadProfileDirectory` 不读 lockfile（源码确认），**不影响启动**；用户下次用 Plugin Manager 装/卸插件时 pnpm 会自动补上；备份里有原文件 |
| 变量高亮语义别名 / Host 落盘 / JSON 导入交互 / 运行时动态 occupant 快照 | 仍未核验 | 属 PHASE 0 遗留缺口，不影响本 MVP |
| Snippets / Inbox 是否删除、与已装 `dsh-prompt@0.4.41` 的分工 | 仍未裁定 | 影响 PHASE 5 范围 |
| 插件业务功能 | 全部未实现 | Prompt Library / 分页 / 分类 / 单页新建表单 / text 变量 / Tasks 循环 / 搜索 / 持久化均属 PHASE 3–8 |

## 7. 一键回滚

把 `backups/desktop-profile-20261205-171557/` 里的三个文件复制回
`C:\Users\Andy\.dsh\profiles\desktop\`，再删除
`node_modules\dsh-productivity-hub` 这个 Junction（只删链接，不删工作区目录），
即完全恢复改动前状态。工作区的 `dsh-productivity-hub/` 可独立保留或删除。

## 8. v1.1 · 首次重启排障实录（用户反馈「左侧没看到插件」）

### 8.1 现场实测

| 检查 | 结果 |
|---|---|
| 进程是否真的重启 | **是**，7 个 `DeepSeek Harness.exe` 创建时间均为 `2026-12-05 17:46:28` |
| 装配是否被 Desktop 回写 | **否**，`package.json` 仍 19 个 bundle + `link:` 依赖；Junction 仍在，5 个文件可读 |
| 崩溃 / renderer 错误 | **无**，当天重启没有新的 crash log；`.dsh/logs/dsh-prompt/2026-12-05.log` 的 `host.start` / `app.boot` 正常 |
| 官方 `loadProfileDirectory()` 解析**真实** desktop profile | **19 layers、0 skippedBundles**，compose 出的 220 条 entry 含 `{"id":"dsh-productivity-hub","name":"dsh-productivity-hub","config":{}}` |
| Node 解析 | `require.resolve('dsh-productivity-hub/package.json')` 与 ESM `import()` Host entry 均成功 |
| 声明格式 | 与已装 `dsh-prompt` 逐字一致、`cordis.patch.yml` 与 `dsh-english-studio` 一致、`client.js` 注册写法与 `fund-market-dashboard` 一致 |
| pnpm 图 | `pnpm-lock.yaml` / `.modules.yaml` 均无此包，`dsh plugin --profile desktop list` 显示 **16 packages**、不含本 bundle |

> 结论：**配置层完全没有嫌疑**。Loader row 存在且未被跳过，问题在「Client module 投递 / factory materialize / slot 注册」这一段。
> `pnpm` 图未登记是事实，但 `loadProfileDirectory` 与 `dsh-client-modules` 都走 Node ESM 解析、不读 lockfile，已实证不构成阻塞。

### 8.2 最可能的根因（强推断，非已证实）

官方 `WebBootEntry.inject` 定义（`dsh-client-modules/src/client/manifest.ts`）：

> `inject` names package rows whose **factories must arrive before this row materializes**, while Cordis separately uses the same package edges to compose entries.

即 `inject` 是**包依赖边**，指向的必须是 graph 里真实存在的 client row。初版 `package.json` 写了：

```json
"inject": ["@deepseek-ai/dsh-client-runtime", "@deepseek-ai/dsh-client-ui-slots"]
```

实测 **这两个包在 `app.asar` 里一个文件都没有**（`0 files`），而 `app.asar` 里只有 `dsh-client-modules`。对照能正常显示侧栏行的两个 bundle：

| bundle | `dsh.client` | 结果 |
|---|---|---|
| `dsh-english-studio` | `{ "platform": "web" }` | 侧栏行可见 |
| `fund-market-dashboard` | `{ "platform": "web", "inject": ["@deepseek-ai/dsh-client-ui-sidebar-right"] }` | inject 目标真实存在，侧栏行可见 |
| 本 bundle（初版） | `inject` 指向两个不存在的包 | **侧栏未出现** |

这正好解释「配置树有 entry、无报错、无崩溃、但界面什么都不出现」：factory 会一直等一个永远不到的依赖，于是 `sidebar.panellist` / `main` 都不注册。次因是 `order: 900` 排到列表末尾，易被折叠区吃掉。

> 诚实边界：这是基于官方 wire 语义 + 本机一手文件 + 三组对照得出的**最强推断**，
> 尚未通过 live slot tree 直接观测到「factory waiting」状态，所以仍标注为待二次重启验证。

### 8.3 修复内容

1. `package.json`：`dsh.client` 收敛为 `{ "platform": "web" }`，与 `dsh-english-studio` 完全对齐；删除 `immediately: true` 与悬空 `inject`。
2. `lib/client.js`：`order: 900` → `100`（官方 SLOT_CONTRACT 示例值）；侧栏图标从灰色 `▦` 改为带品牌色底 / 选中反白的 `PH` 字样，便于在侧栏中辨认。
3. 未改动 `profiles/desktop` 任何配置文件；修复只落在工作区 bundle 内（Junction 实时可见）。

### 8.4 修复后验证（21 项全 PASS）

用 `ELECTRON_RUN_AS_NODE=1` 加载官方 `dsh-app-boot` 只读函数，对**真实 desktop profile** 复跑：

- `node --check` 双文件通过；Host entry ESM `import()` 导出 `apply / inject / name`
- `dsh.client` 为最简合法声明、`exports["./client"]` 为字符串、client 文件存在
- `client.js` 单条 `__ModuleLoader__.load`、`order: 100`、两个 slot 注册、`id === key`、纯 ASCII
- 真实 profile：**19 layers、0 skippedBundles、hub entry 存在**
- 两个悬空 inject 目标包在 `app.asar` 中确认不存在（修复必要性证据）

### 8.5 仍需二次重启

Desktop 的 `main()` 启动时一次性 `loadProfileDirectory()`，无文件 watcher；`package.json` 的 `dsh.client` 变更需 Host 重新扫描，因此**必须再重启一次 DSH**（`client.js` 的改动可能经 HMR 生效，但声明变更不会）。

若二次重启后仍不出现，下一步按优先级：

1. 在 DSH 会话内执行 `cordis_inspect what:"client"`，回贴 live slot tree，直接看 `sidebar.panellist` 的 occupants 是否含 `dsh-productivity-hub`；
2. 核验 `dsh-better-sidebar@0.33.0` 是否接管了侧栏渲染并过滤原生 `sidebar.panellist` 行；
3. 用插件管理器对 bundle 做一次 `disable → enable`，触发 `internal/plugin` emission 让 client-modules 重新 reconcile；
4. 若确认侧栏被接管，改用 `dsh-better-sidebar` 暴露的 service 注册 tab（PHASE 0 决策 D16）。

### 8.6 已知装配差异（明确记录）

`pnpm-lock.yaml` / `node_modules/.modules.yaml` 未登记本 bundle，`dsh plugin --profile desktop list` 显示 16 个包。
这是**有意选择**：不跑 `pnpm install`，避免 pnpm 重算用户既有 16 个依赖（含多个 git / tarball 源）造成环境漂移。
已由源码与 Node 实证：Loader 解析与 client-modules 扫描都不依赖 pnpm 图。
日后若通过 Plugin Manager 卸载/重装，pnpm 会自然补齐。

---

## 9. v1.2 · 第二次重启排障与根因定案

### 9.1 推翻 v1.1 的推断

用户第二次重启后侧栏仍无插件，并回贴了 `cordis_inspect what:"client"` 的结果
（116 slots / 23 owner 包 / 15 个空位 / 6 条 `CLIENT_NOTES`）。其中两条硬规则与本 bundle 实现对照后不符：

> 1. 只能走 `ctx.slots.register(options, Component)`，且插件返回对象里必须声明 `inject: ['slots']`，否则席位被扣留。
> 2. 必须用 `ctx.slots.inject(key, () => ctx.slots.register(...))` 包裹；向未声明 slot 注册会抛错。

**反证 v1.1 的悬空依赖推断**：同 profile 的 `dsh-english-studio` 用的就是
`dsh.client = { platform: "web" }` 且侧栏可见；删除悬空 `inject` 是必要清理，但不是「仍不出现」的根因。

**真正根因**：Client plugin 对象的 `inject` 被写成了**函数**，而不是静态服务数组。

### 9.2 根因证据链（全部为 `app.asar` 一手源码，只读提取）

| # | 源码位置 | 事实 |
|---|---|---|
| 1 | `@deepseek-ai/cordis/lib/index.js:1560-1573` `Inject.resolve` | `Array.isArray(inject)` → 逐项写入 `{ [name]: null }`；其余走 `Object.keys(inject)`。函数没有自有可枚举键 → 得到**空 map `{}`** |
| 2 | `@deepseek-ai/cordis/src/registry.ts:330` | `new Fiber(this.ctx, config, Inject.resolve(plugin.inject), ...)` → 空 map 落到 `fiber.inject` |
| 3 | `dsh-cordis-client-runner/src/client/guard.ts:195` | `const declared = new Set(Object.keys(ctx.fiber.inject))` → 空集合 |
| 4 | `guard.ts:199-206` `denyRead` | 读取未声明服务时抛 guard rejection，报错原文含：「Declare it on the plugin you return: `{ inject: ['slots', …], apply(ctx) { … } }` — a plain `function` has no declaration site」 |
| 5 | `guard.ts:214` / `runtime.ts:405-410` | `ctx.slots` 需经 `declared.has('slots')` 才返回 `guardedSlots`；runtime 注释明写「the function form has no declaration site and therefore reaches no service」 |
| 6 | `runtime.ts:393` | `waitingFor = Object.keys(fiber.inject).filter(...)`，空声明也让 pending 诊断看不到任何等待项 |

**因果闭环**：旧 `client.js` 中 `inject` 是函数 → `fiber.inject = {}` → `apply()` 里一读 `ctx.slots` 就被 guard 拒绝 → `apply` 失败 → 两个 seat 都没注册 → 配置树正常、无崩溃、无日志、界面毫无变化。与两轮实测现象完全吻合。

### 9.3 一并修正的另外两处偏差

| 偏差 | 官方依据 | 处理 |
|---|---|---|
| 用 `ctx.effect()` 包住 `slots.inject`，并加了「直接 `register` 兜底」 | `dsh-client-ui-renderer/src/client/registry.ts:487`：`SlotCore.register` 先做 load-time validation（含 undeclared target），**向未声明 slot 注册会抛错**；`registry.ts:209-269` 的 `slots.inject` 才是声明生命周期机制（owner 重挂载会重跑 callback） | 删除兜底与 `ctx.effect`，只保留 `ctx.slots.inject` |
| `main` options 多带 `inject: () => ({})` | catalog 的 `main.registerOptions` **只有 `key`**（必填） | 收敛为官方示例 `{ name: 'main', key: PANEL_ID }`；`label` 由 thunk 改为字符串（catalog 允许两者，取示例最简） |

从 catalog `example` 字段提取的官方原文：

```js
// sidebar.panellist
return {
  inject: ['slots'],
  apply(ctx) {
    ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
      { name: 'sidebar.panellist', id: 'my-entry', order: 100, label: 'My entry' },
      () => React.createElement('div', null, 'hello'),
    ))
  },
}
// main
ctx.slots.inject('main', () => ctx.slots.register(
  { name: 'main', key: '<one key the owner dispatches>' }, Component))
```

> 注：`docs/SLOT_CONTRACT.md` §3 早在 PHASE 0 就记录了正确形态，是**实现环节偏离了已定契约**，不是契约缺失。

### 9.4 本轮改动文件

| 文件 | 改动 |
|---|---|
| `dsh-productivity-hub/lib/client.js` | 重写为官方 plugin object 形态：静态 `inject = ['slots']`、`apply()` 内两次 `ctx.slots.inject`、无 `ctx.effect` / 无兜底、`main` 仅 `{name,key}`、`label` 字符串；新增 `window.__DSH_HUB_CLIENT__` beacon（`loaded` / `applied` / `injections` / `registered.sidebar|main` / `paths` / `errors`）与 `[dsh-productivity-hub]` 前缀日志；面板版本标 `v0.1.2` |
| `dsh-productivity-hub/lib/index.js` | Host entry 明确 `export const inject = []`（数组形态） |
| `tools/verify_client.js` | 重写为 **27 项断言**，覆盖源码形态、plugin object、两种 slot 声明时序、Host entry |
| `tools/extract_slot_examples.py` | 新增，只读提取 catalog 的 `example` 字段 |
| `profiles/desktop/**` | **零改动**（Junction 实时可见工作区 bundle） |

`package.json` / `cordis.patch.yml` / `icon.svg` 保持不变。

### 9.5 与同 profile 已可见插件的交叉验证

| 对照对象 | 观察 | 结论 |
|---|---|---|
| `dsh-ws-recency/client.js:6473` | `ctx.slots.inject("sidebar.panellist", function(){ return ctx.slots.register({...}, SearchPanelIcon) })` | 与修复后形态**一致**，且该插件侧栏行可见 |
| `dsh-english-studio` | `dsh.client = { platform: "web" }` | manifest 最简形态合法 |
| `andy-workspace/lib/client.js` | 直接 `ctx.slots.register`（无 inject 包裹） | 可用，但依赖 owner 已挂载；不是稳健写法 |
| `dsh-better-sidebar` | 全文无 `sidebar.panellist` 引用 | **排除**「侧栏被接管 / 原生 panellist 行被过滤」 |
| `@michengai/dsh-archive-manager`、`dsh-skills-manager`、`andy-workspace`、`dsh-ws-recency`、`dshmarket` | 均注册 `sidebar.panellist` | 该 slot 在本 profile 确实有效 |

### 9.6 装配层复核（本轮重跑，全部 PASS）

- `dsh.profile.bundles` = **19**，含 `dsh-productivity-hub`；`dependencies` 为 `link:<工作区>`。
- `createRequire(profile)` 解析 `dsh-productivity-hub/package.json` 与 `./client`，均落到
  `C:\Users\Andy\WorkBuddy\2026-12-04-23-46-33\dsh-productivity-hub\lib\client.js`（5,304 B），Junction 有效。
- `dsh-app-boot/lib/index.js:1800-1835` `loadProfileDirectory()` 源码确认：遍历 `dsh.profile.bundles` →
  `resolveBundleDir` → 读**每个 bundle 自己的** `dsh.bundle.patch` → 作为 layer。
  因此**无需**把 `insert` 合并进 profile 的 `cordis.patch.yml`；该文件与备份哈希一致
  （`7cc53d5d…`），未被误改，bundle 的 patch 格式与 `dsh-english-studio` 逐字一致。
- `.dsh` 目录内除 `profiles/desktop/package.json` 外无任何 `dsh-productivity-hub` 记录；
  `settings.yaml` 无插件开关项 → **无持久化 disabled / crash 标记**。

### 9.7 离线验证结果：`node tools/verify_client.js` → 27 / 27 PASS

| 分组 | 项数 | 要点 |
|---|---|---|
| manifest / 源码形态 | 9 | 纯 ASCII、单条 ModuleLoader、无函数形态 `inject`、无 `priority`、**只使用随包已存在的 `--dsw-alias-*` 且无字面 hex 色值**、无 `ctx.effect` / 直接 register 兜底、`dsh.client` 最简、`exports["./client"]` 字符串、Host `inject` 数组 |
| plugin object | 6 | `inject === ['slots']`、`apply` 为注册点、beacon 记录 `apply()`、无错误 |
| 时序 A：slot 已声明 | 6 | 两次 `slots.inject`、恰好两个 seat、两个 options 与官方示例字段完全一致、组件可渲染、beacon 双 true |
| 时序 B：owner 未挂载 | 4 | **未声明时不得提前 register**、两次 inject 已挂起、声明 epoch 到达后两个 seat 就位、无重复无错误 |
| Host entry | 2 | ESM 导出种类正确、`apply({})` 可调用 |

补充核验（本轮新增）：`require('react')` 被同 profile 12 个已装 bundle（含可见的
`dsh-ws-recency` / `andy-workspace`）使用，模块表 seed 供给成立；从
`dsh-client-ui-theme/lib/client.js` 枚举全部 `--dsw-alias-*` 后确认，原先臆造的
`--dsw-alias-border-base` **不存在**，已改为真实别名 `--dsw-alias-border-l2`，
并去掉全部字面 hex 色值（含 `#FFFFFF`），改为 `var(--dsw-alias-label-primary-inverted)` 等真实别名。

`node --check` 对 `client.js` / `index.js` / `verify_client.js` 均通过。

### 9.8 第三次重启与诊断步骤（需用户执行）

1. **重启 DSH Desktop**（必须：`dsh.client` 声明与 client bundle 的 `artifactRevision` 基于
   `mtimeMs / ctimeMs / size`，需 Host 重新扫描）。也可先试窗口 `Ctrl+R` 看 HMR 是否生效。
2. 观察左侧栏是否出现 `PH` 图标行（label `Productivity Hub`，`order: 100`）。
3. 若仍未出现，在 DSH 窗口的浏览器 Console 执行：

```js
window.__DSH_HUB_CLIENT__ || 'client module not delivered'
```

| 返回值 | 判读 | 下一步 |
|---|---|---|
| `'client module not delivered'` | Host 未下发 client bundle | 查浏览器侧加载报告（`what:"temporary"`）与 `dsh plugin --profile desktop list` |
| `{ applied: false, ... }` | factory 执行了但 `apply` 未被调用 → `inject:['slots']` 在等 slots 服务 | 查 pending 包 / `waitingFor` |
| `{ applied: true, injections: [...], registered: {sidebar:false, main:false} }` | inject 已挂起、owner 尚未声明 | 查 live slot tree 的 `sidebar.panellist` occupants |
| `errors` 非空 / Console 有 `service "slots" is not declared` | guard 拒绝 | 回贴错误全文 |
| `registered: {sidebar:true, main:true}` 但界面无图标 | 注册成功、渲染层被过滤 | 回贴 live slot tree 与 `dsh-better-sidebar` 状态 |

4. 备选：用插件管理器对 bundle 做一次 `disable → enable`，触发 client-modules reconcile。

### 9.9 诚实边界

- 本轮结论来自**随包编译期源码 + 静态模拟**，不是运行时 live 观测。
- 用户回贴的 `cordis_inspect what:"client"` 数据是**编译期 slot 目录**（文件头自述
  "compile-time contract of the shipped web bundle's slot surface"），仍不是某一活页面的
  occupant 快照；§6 的动态 occupant 缺口依旧存在。
- **运行时渲染未验证前，任务 #18（PHASE 1）与 #29（PHASE 1-B）不得标完成。**

---

**交付边界**：本轮交付的是**按官方运行时契约修正后的最小插件 bundle + 装配复核 + 27 项离线验证 + 诊断手段**，
不是完整产品，也不是「插件已在运行时验证通过」。
