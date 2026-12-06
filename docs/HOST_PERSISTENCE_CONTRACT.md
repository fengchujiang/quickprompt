# QuickPrompt · Host 持久化与通信契约核验报告

Version 1.0 · 2026-12-05 · DSH Desktop `0.2.2-rc.5`
依据：本机 `app.asar` 只读提取 + 同 `profiles/desktop` 已运行第三方插件源码实证
解锁：PHASE 0 最后一项硬阻塞「Host 侧业务记录落盘方式」（原 `DEVELOPMENT_ROADMAP.md` §4.2 / `AGENTS.md` §7.4 / `DESIGN.md` §8-3）

> **核验立场**：只采信本机随包源码与当前 profile 中确实在运行的插件实现；官方文档未覆盖的部分不做推断，
> 第三方插件的做法标注为「实证先例」而非「官方通用 API」。

---

## 1. 结论摘要（8 条）

| # | 问题 | 结论 | 证据强度 |
|---|---|---|---|
| 1 | Host entry 如何声明业务 schema | 官方栈是 `defineDomain({...})` + `ctx.storageDomain.open(spec)` → `domain.table(name)`；落盘 `<DSH_HOME>/storages/<unit>.json` | **官方源码 + 已运行插件双证** |
| 2 | `ctx.remote.<namespace>` 怎么生成 | Typert 装饰器 `@Remote()` + 构建期 generator 扫描 `lib/host/*.js`；Client 通过 `ctx.remote.<ns>.<method>()` 调。**本机 5 个第三方插件无一使用** | 官方源码 + 本机反证 |
| 3 | 业务记录落在磁盘哪里 | `<DSH_HOME>/storages/<name>.json`，`single` 布局；`cordis.patch.yml` 只承载偏好，不承载业务记录 | 官方源码 + 已运行插件注释 |
| 4 | 导出用的 exact Fetch route 怎么注册 | `ctx.webServer.register({ kind:'exact'|'prefix', path, handler })`，在 `ctx.effect()` 内注册并返回 disposer；`web-client.md:32` 明确「feature-owned downloads register exact Fetch routes」 | **官方 + 双先例** |
| 5 | `ctx.configForms` 能否存业务记录 | **不能**。它是 namespace-scoped 偏好存储，有 schema 校验 / 原子写，但明确不适合大量记录；`ui-settings` 的 Known Limitation 还说明偏好在已认证浏览器间共享 | 官方文档 + 官方注释 |
| 6 | `ctx.shortcuts` 的 Client 注册形态 | `ctx.shortcuts.register(spec)`，含 id / title / category / profiles / defaults / handler，返回 disposer，须在 `ctx.effect()` 内调用；六 profile 显式默认值 | 官方 README + 本机构建产物反查（**无第三方调用先例**） |
| 7 | `shell.overlay` 命令面板 | 官方示例 `{ name:'shell.overlay', id, order, label }`；外层 `pointerEvents:'none'`，可交互子元素 `'auto'`；`dsh-ws-recency` 与 `dsh-prompt` 均在同 profile 实证注册 | 官方 catalog + 双先例 |
| 8 | 有没有「不需要 Host 存储」的合法路径 | **没有**。`configForms` 只适合偏好；`registration store` 是会话视图态；浏览器存储被 `web-client` 架构红线排除（Host 是唯一权威） | 官方文档 |

**一句话判断**：本机唯一被实证跑通的落法是 **Host 侧权威存储 + Client 经同源 HTTP 桥读写**。
`ctx.remote.*` 虽然官方文档完备，但属于构建期生成式 API，本机 profile 内没有任何第三方插件用它，
在缺少 generator 工具链的 linked bundle 里风险显著更高。

---

## 2. 逐条证据

### 2.1 官方存储栈（`defineDomain` / `storageDomain`）

`dsh-prompt@0.4.41` 的 `lib/index.js` 文件头（本机 `profiles/desktop/node_modules/dsh-prompt/lib/index.js`）：

```
* - 官方存储栈：ctx.storageDomain.open(dsh_prompt) → 落盘 <home>/storages/dsh_prompt.json
*   （single 布局，与 message_feedback.json 同构；卸载不清理，重装同版本直接复用）。
* - 暴露方式：HTTP 桥 ctx.webServer.register({ kind: 'prefix', path: '/_dsh/dsh-prompt' })，
*   client 经同源 fetch 读写（不用 ctx.remote.* —— 第三方同包 Remote 最小例子未有
*   profile 内先例，HTTP 桥有 usage-panel + vision-router 双先例，风险更低）。
* - 热重载：domain 名每进程只允许 open 一次，fiber dispose + re-import 后新 apply()
*   复用 globalThis 单例，否则 already-open 会拖垮整个 host。
```

实现要点（同文件）：

| 位置 | 片段 |
|---|---|
| `:18` | `import { defineDomain, domainTable } from "@deepseek-ai/dsh-storage-domain";` |
| `:32` | `export const name = "dsh-prompt";` |
| `:35` | `export const inject = ["storageDomain", "webServer"];` |
| `:119` | `export const promptDomainSpec = defineDomain({ name:"dsh_prompt", version:0, layout:"single", tables:{...}, global:{...} });` |
| `:158` | `const domain = await this.storageDomain.open(promptDomainSpec);` |
| `:159-161` | `this.customs = domain.table("customs"); ...` |
| `:1080` | `export function apply(ctx, config = {})` |
| `:1122` | `ctx.effect(() => ctx.webServer.register(route), "dsh-prompt: routes");` |

> unit 名必须匹配 `/^[a-z][a-z0-9_]*$/`，**连字符非法**。

### 2.2 `ctx.remote.*` 是构建期生成式

官方源码 `dsh-cordis-client-runner/src/host.ts:106`：

```
// Typert decorators are build-time; Cordis cannot discover them at runtime.
// A generator scans lib/host/*.js and emits a manifest for both halves.
```

`dsh-client-modules/src/host.ts:19`：

```
// We do not implement the Remote decorators or the generator here; the CLI
// owns those. A feature plugin ships whatever the generator produced and
// ctx.remote.<namespace> becomes the client handle.
```

本机反证：扫描 `profiles/desktop/node_modules` 下 5 个带 Host entry 的第三方插件，
`dsh-ws-recency` / `fund-market-dashboard` / `andy-workspace` / `dsh-english-studio` / `dsh-prompt`
均无 `@Remote` / `remote.HostService` / `ctx.remote.*` 调用；它们统一改用 `ctx.webServer` 前缀路由。

### 2.3 HTTP 桥（`exact` / `prefix`）

| 来源 | 写法 |
|---|---|
| `dsh-usage-statistics-panel`（官方风格先例） | `ctx.webServer.register({ kind:"exact", path:"/_dsh/usage-statistics-panel/state", handler })` |
| `dsh-prompt` | `ctx.webServer.register({ kind:"prefix", path:"/_dsh/dsh-prompt", handler })` |
| `dsh-prompt/lib/index.js:1077` | `return { kind: "prefix", path: "/_dsh/dsh-prompt", handler };` |
| `dsh-prompt/lib/index.js:945` | `const handler = async (req, res) => { ... }` |
| `dsh-prompt/lib/index.js:379` | `res.writeHead(status, {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}); res.end(JSON.stringify(value));` |
| Client 侧 | `fetch("/_dsh/dsh-prompt/store")` / `fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)})` |

**最小同源围栏**（`dsh-prompt/lib/index.js:683`）：loopback `Host` 头必填、`sec-fetch-site` 不得为
`cross-site`、`Origin` 的 host 必须与 `Host` 一致。

### 2.4 插件 `inject` 必须是静态数组（Client 与 Host 同规则）

`cordis/lib/index.js` 的 `Inject.resolve`：数组/对象形态能归一化成服务表；
函数形态走 `Object.keys(fn)` 得到空表 → `fiber.inject = {}` →
`client-runner/src/client/guard.ts:195` 的 `declared` 为空集合 → 读 `ctx.slots` 触发
`denyRead` 抛 guard rejection（`:199-206` 报错原文明确要求 `{ inject:['slots',…], apply(ctx){…} }`）。

> 这正是上一版插件两次重启都不出现侧栏的根因，已在 `docs/PHASE1_LOAD_TEST.md` §9 记录。

### 2.5 `ctx.configForms` 的边界

`ui-settings/src/client/registry.ts:35`：配置表单只注册偏好字段、做 schema 校验与原子写，
不提供记录集合。官方文档 `ui-settings/README.md` 的 Known Limitation：
*"Host preferences are shared across authenticated entries."*
→ 把 2,000 条 Prompt 塞进偏好文档既不合法也不安全。

### 2.6 `ctx.shortcuts`（已核验 API，暂不采用）

```
ctx.shortcuts.register({
  id: "quickprompt.openPalette", title: "QuickPrompt: Open search",
  category: "QuickPrompt", profiles: ["desktop:windows","desktop:macos",...],
  defaults: { "desktop:windows": "Mod+Shift+Comma", ... },
  handler: () => { ... }
})
```
`shortcuts/src/client/shortcut-service.ts:112` 的 `normalizeChord()` 要求 `Mod+Alt` / `Mod+Shift`
组合，Windows/macOS Web 两键白名单是 `Mod+Slash` / `Mod+Backslash` / `Control+Backquote`，
Linux Web 仅 `Mod+Slash` / `Mod+Shift+Comma` / `Mod+Shift+Period`。**本机无第三方调用先例**，
平台投递仍需运行时验证。

### 2.7 `shell.overlay`

官方 `slot-catalog.ts` 的 `example`：

```js
return {
  inject: ['slots'],
  apply(ctx) {
    ctx.slots.inject('shell.overlay', () => ctx.slots.register(
      { name: 'shell.overlay', id: 'my-entry', order: 100, label: 'My entry' },
      () => React.createElement('div', null, 'hello'),
    ))
  },
}
```

`dsh-prompt/lib/client.js`（压缩构建产物）实证：
`ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register({name:"shell.overlay",id:"dsh-prompt-smart-card",..."pointerEvents":"none"}})), "dsh-prompt: smart card")`。

> 注：`dsh-prompt` 用 `ctx.effect` **仅登记 disposer**，`register` 仍只在 `slots.inject` 回调内。
> 这与本插件上一版「`ctx.effect` 包裹 + 直接 register 兜底」的失败写法不是一回事；
> 真正致命的是兜底注册与函数形态 `inject`。QuickPrompt v0.2.0 保持 `slots.inject` 直调，
> 不引入未验证的额外动词。

### 2.8 安全与数据规则

- `dsh-client-modules/src/host.ts:66` 的构建期门禁会拒绝 `file:` / `gopher:` / `data:` 导入 URL，
  说明 Host 侧对输入有独立校验职责 —— QuickPrompt 的导入在 Host 侧重新校验完整 schema。
- `storage-json` 无跨进程写锁（官方已知限制），同文件双写 last-write-wins。
  QuickPrompt 因此把所有写入串行化（`writeChain`）并用临时文件 + `rename` 原子替换。

---

## 3. QuickPrompt v0.2.0 的落地决策

| 项 | 选择 | 理由 |
|---|---|---|
| 权威数据 | `~/.dsh/storages/quickprompt.json` | 与官方存储域同目录；Host 唯一持有，浏览器不存第二份 |
| 存储实现 | `node:fs` 原子写 + 写入串行链 + `.bak` 上一版 | `@deepseek-ai/dsh-storage-domain` 在 linked bundle 中 `require.resolve` 解析失败（实测 `MODULE_NOT_FOUND`）；`node:*` 内置模块零依赖、离线可用 |
| Host 依赖声明 | `export const inject = ['webServer']` | 只需要 HTTP 桥服务；不声明解析不到的服务 |
| 路由 | `ctx.effect(() => ctx.webServer.register({kind:'prefix',path:'/_dsh/quickprompt',handler}))` | 与 `dsh-prompt` 实证写法逐字对齐 |
| 端点 | `GET/POST /state`、`GET /export`、`POST /import` | 导出走 feature-owned Fetch route；导入在 Host 侧校验合并 |
| 校验 | Client 侧 `qpValidateState` + Host 侧 `validateState` 双份独立实现 | Host 不信任浏览器提交 |
| 失败保护 | Host 不可达 → 只读模式，**禁止任何写回** | 防止空数据覆盖既有记录 |
| Client plugin | `inject = ['slots']` 静态数组 + `slots.inject` 三 seat | 官方示例形态；`sidebar.panellist` / `main` / `shell.overlay` |
| 快捷键 | React `useEffect` + 标准 `keydown`（`Mod+Shift+Comma` / `Esc`） | `ctx.shortcuts` 已核验但无本机先例，避免引入未验证服务依赖 |
| 偏好 | 存于 Host state 的 `prefs` 段 | `ctx.configForms` 官方明确只适合偏好，但同样存在服务依赖不确定性；当前实现已满足「不把记录塞进 settings」的红线 |

### 已知偏离（相对 `AGENTS.md` v2.5）

1. **未用 `ctx.storageDomain` / `defineDomain`**：改用 `node:fs`。原因是依赖不可解析；
   落盘位置与「Host 唯一权威」红线保持一致。
2. **未用 `ctx.remote.<namespace>`**：改用同源 HTTP 桥。本机所有第三方插件都这么做，
   官方 `web-client` 也认可 exact Fetch route；导入合并仍在 Host 侧执行。
3. **未用 `ctx.configForms` / `ctx.shortcuts`**：两者 API 已核验，但为避免未验证服务依赖，
   分别用 Host `prefs` 段与标准键盘事件等价实现。
4. **源码是纯 JS 片段拼接，不是 TypeScript + CSS Modules**：linked bundle 没有 TS/esbuild 工具链，
   `tools/build.cjs` 用零依赖拼接产出单文件 `lib/client.js`；组件样式为 scoped `.qp-*` CSS，
   颜色全部取自已核验的 `--dsw-alias-*`。
5. **Snippets / Inbox 未建第二套数据模型**：用户此前质疑与 Prompts 重复；
   Snippet 能力由 Prompt 的收藏 / 一键复制承载，Inbox 由「快速新建未分类 Prompt」承载。
   **R3 已于 2026-12-05 由用户裁定关闭：不恢复独立模块**，此项由「已知偏离」转为最终设计。

---

## 4. 仍未验证（不得报为完成）

| 项 | 获取方式 |
|---|---|
| 真实 DSH 窗口渲染（侧栏 QP 行 / 主面板 / 三 seat / 命令面板） | 用户重启 DSH 后回贴；`window.__DSH_QUICKPROMPT__` 判读 |
| `~/.dsh/storages/quickprompt.json` 在真实 Host 进程中的读写 | 同上，创建一条 Prompt 后看文件与 `.bak` |
| `light` / `dark` / `system` 三主题实测 | 宿主 Settings 切换 |
| `Mod+Shift+Comma` 平台投递 | 运行时按键测试 |
| 大数据集（2,000 Prompts / 1,000 Tasks）响应 | 运行时压测 |
| 导入文件选择交互在 DSH renderer 中的表现 | 运行时点击一次导入 |
| 与 `dsh-prompt@0.4.41` 的用户感知边界（R1） | 用户裁定 |

按 `DESIGN.md` §9：**「官方契约上存在合法路径」≠「已跑通」**；上述任一项未通过前，
PHASE 1–8 均不得标记为完成。
