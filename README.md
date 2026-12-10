# QuickPrompt

DSH 左侧栏主面板插件：Prompt Library、分类管理、仅 `text` 长文本变量、轻量循环任务与 JSON 备份。
Version `0.2.34` · 目标运行时 DSH Desktop `0.2.2-rc.5` · 纯本地、零外部依赖、离线可构建。
UI 视觉语言：**Fluent 2**（`https://fluent2.microsoft.design/`），设计规范见仓库根目录 [`DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) —— **任何 UI 改动优先参考该文档**。

---

## 1. 功能

| 模块 | 已实现 |
|---|---|
| Prompt Library | 新建 / 编辑 / 软删除 / 收藏 / **置顶（图钉图标，已置顶为品牌色实心）** / **整条复制（副本标题自动追加 `- 1`、`- 2`，含变量与模板全量深拷贝）**；标题 + 原始模板；按标题 / 描述 / 内容 / 标签全文搜索；四种排序；列表固定分页条（10 / 20 / 50，默认 20） |
| 单页新建表单 | 分类选择 + `+ 新建分类` 内联创建、变量开关（不需要 / 需要变量）、变量设置（单行输入 + 一键复制 `{{变量名}}`）、标题 / 模板、创建，全部一屏完成；空名 / 重名校验；未使用变量与未声明占位符提示（v0.2.3 起表单不再提供描述输入，数据字段保留兼容旧数据） |
| 变量 | **只有 `type: "text"`**；textarea 自动撑高 3→12 行、实时保留换行与首尾空白、不 trim 不截断；**改变量名或删除变量即时同步模板中的 `{{占位符}}`（精确 token，不误伤 `{{ab}}`）**；渲染逐段扫描插入（非简单正则替换）；`Copy rendered` / `Copy original` 均保留换行；**编辑框为单层纯文本（不上色，保证光标与字形同层绝不偏移），占位符在框下一行实时列出，详情页仍以红字呈现**；**输入 `{{` / `｛｛` 弹出光标跟随的变量补全，↑↓ 选择、Enter/Tab 插入并补全 `}}`，输入不存在的名字直接新建变量** |
| 分类管理 | 默认「未分类」不可删改；新建 / 改名（空名与重名校验）/ 删除（二次确认，其下 Prompt 归入「未分类」）/ 上移下移；使用计数；列表与全局搜索均按分类筛选 |
| 待办 | 完成 / 重开、5 个宿主语义色、名称 / 提醒日期 / 提醒时间可改、**日历（左月历 + 右当日明细）/ 未完成 / 全部 / 已完成** 四视图 + 仅循环过滤、批量删除已完成 + 一次撤销、**循环待办删除三选弹窗（仅当前日期 / 全部循环日期 / 取消）** |
| 循环规则 | `none` / `daily`（每 N 天）/ `weekly`（多选星期 + 每 N 周）/ `monthly`（几号或月末 + 小月钳制或跳过）；发生预览；完成只写一条 completion，规则保持生效；exception 支持单次跳过（「仅删除当前日期」即用此机制）与覆盖；批量删除只清完成记录 |
| 备份 | `GET /_dsh/quickprompt/export` exact Fetch route 下载 / 复制 JSON；文件选择或粘贴导入；预览条数；合并（默认保留现有）或覆盖（二次确认）；Host 侧独立校验完整 schema 后落盘 |
| 全局搜索 | `shell.overlay` 命令面板（外层 click-through，内层接管 pointer events）；`Mod+Shift+Comma` 打开、`Esc` 关闭、`↑↓` 选择、`Enter` 打开；Prompts / Tasks / Categories 分组 |
| 主题 / 响应式 | 跟随宿主 `light` / `dark` / `system`；只用已核验的 `--dsw-alias-*`，无字面色值；按主面板实际宽度（ResizeObserver）在 <768 / <400 降级 |

**不含**：优先级、提醒、日历、子任务、统计、番茄钟、拖拽排序、独立 Snippets / Inbox 模块（见 §6）。

---

## 2. 架构

```
sidebar.panellist  ──►  QP 图标行（id: quickprompt）
main (keyed)       ──►  MainPanel（key: quickprompt，与侧栏 id 一致）
shell.overlay      ──►  CommandPalette（fresh id: quickprompt-palette）

MainPanel ── props: JSON state + callbacks ──► Store（apply 闭包）
                                                 │
                      同源 fetch /_dsh/quickprompt/{state,export,import}
                                                 │
                      Host entry (ESM) ──► ctx.webServer.register(prefix)
                                                 │
                      ~/.dsh/storages/quickprompt.json  ← 唯一权威
                      + quickprompt.json.bak           ← 上一版本
```

- **Host 是唯一权威**。浏览器不存第二份真值，无 IndexedDB / localStorage / Dexie。
- **写入**：临时文件 → `rename` 原子替换；写入前保留 `.bak`；所有写入串行化。
- **只读保护**：Host 不可达时插件进入只读模式，任何 `update` 被拒绝，绝不把空状态写回覆盖数据。
- **主题**：颜色全部来自随包 token sheets 中真实存在的 `--dsw-alias-*`，无 hex / 命名色 / 自建色板。

契约依据与逐条源码证据见 `../docs/HOST_PERSISTENCE_CONTRACT.md`。

---

## 3. 目录

```
quickprompt/
├── package.json            # name: quickprompt · dsh.client: {platform:"web"}
├── cordis.patch.yml        # 一条 Host Loader 行
├── icon.svg                # QP 品牌图标（currentColor）
├── lib/
│   ├── index.js            # Host entry（ESM，inject: ['webServer']）
│   ├── host-store.js       # node:fs 原子存储 + 独立校验 + 导入合并
│   └── client.js           # 构建产物：单文件 ModuleLoader factory（勿手改）
├── src/
│   ├── _head.part.js       # factory 头 + 诊断 beacon
│   ├── core.js             # 纯函数：数据模型 / 循环 / 分页 / 校验 / 备份
│   ├── ui-widgets.js       # 基础控件 + Prompt 表单 / 详情 / 列表
│   ├── ui-views.js         # Tasks / 分类 / 备份 / 命令面板 / MainPanel
│   ├── entry.js            # Store + slot 注册 + plugin object
│   └── _tail.part.js       # factory 尾
└── tools/
    ├── build.cjs           # 零依赖拼接 + 构建期红线断言
    └── verify.cjs          # 67 项离线验证
```

`src/` 每个完整文件都能单独通过 `node --check`；`lib/client.js` 由 `build.cjs` 拼接生成。
运行时只下发一个 client entry、只 seed 少量模块（`react` 已实证可用），因此不引入 TS / 打包器。

---

## 4. 构建与验证

```bash
cd quickprompt
node tools/build.cjs       # 重新生成 lib/client.js（含 9 条构建期断言）
node tools/verify.cjs      # 67 项离线验证，含 Host ESM 真实 import
```

`verify.cjs` 覆盖：manifest / 主题别明白名单 / 纯业务逻辑单测 / 循环规则边界（含 31 号小月与闰年）
/ 备份合并与覆盖 / Host HTTP 路由与同源围栏（隔离 `DSH_HOME`，不碰真实数据）
/ Client ModuleLoader 两种 slot 声明时序 / Store 的读写与只读保护 / 真实 profile 装配。

---

## 5. 装配与运行时验收

已装配进 `C:\Users\Andy\.dsh\profiles\desktop`：

- `package.json` → `dependencies.quickprompt = "link:<工作区>/quickprompt"`
- `package.json` → `dsh.profile.bundles` 末项 `quickprompt`（19 个 bundle）
- `node_modules/quickprompt` → Junction 指向工作区 bundle
- GBK 编码的 `cordis.patch.yml` **未改动**（与备份哈希一致）

> **必须重启 DSH**：client bundle 的 revision 基于 mtime / size，且 bundle id 已改名，
> Host 需重新扫描 profile 才会下发新的 Loader 行。

重启后验收：

1. 左侧栏出现 `QP` 图标行，点击打开 QuickPrompt 主面板（初始视图 = Prompts）。
2. 新建一条 Prompt（含一个多行变量）→ 检查 `~/.dsh/storages/quickprompt.json` 与 `.bak` 生成。
3. 重启 DSH 再打开，数据仍在；`light` / `dark` / `system` 切换均无溢出。
4. `Mod+Shift+Comma` 打开命令面板；`Esc` 关闭；分组结果可打开 / 复制。
5. 新建一条「每周一、周二」循环任务，勾选今天完成后，规则仍显示且下次发生已更新。
6. 导出 JSON → 导入（合并）→ 无重复 id；覆盖模式有二次确认。

### 诊断判读表

在 DSH 窗口 Console 执行：

```js
window.__DSH_QUICKPROMPT__ || 'client module not delivered'
```

| 返回 | 含义 | 下一步 |
|---|---|---|
| `'client module not delivered'` | 模块未下发 | 确认重启过 DSH；检查 profile 的 `bundles` 与 Junction |
| `{ applied:false }` | factory 跑了但 `apply` 未调用 | 检查 `inject` 是否为静态数组 `['slots']` |
| `{ applied:true, injections:[] }` | 服务声明失败 | guard 拒绝，检查 plugin object 形态 |
| `{ registered:{sidebar:false,...} }` | slot owner 未声明 | 确认 `dsh-better-sidebar` 未接管；或 disable→enable 触发 reconcile |
| `{ host:'route missing' }` 且界面只读 | HTTP 桥未注册 | 检查 Host entry 的 `inject:['webServer']` 与 `ctx.effect` |
| `{ registered:{sidebar:true,main:true,palette:true}, host:'saved' }` | **全部正常** | 完成验收 |

---

## 6. 已知限制 / 待裁定

1. **运行时部分验证**：用户重启 DSH 后**左侧栏 `QP` 行已确认出现**；但主面板、命令面板、Add variable 交互、
   Host 落盘读写、三主题与快捷键均**不是 DSH live 观测**。按 `DESIGN.md` §9，真实窗口渲染全部通过前不得报为「完成」。
2. **Snippets / Inbox（R3 已裁定关闭）**：用户 2026-12-05 明确「不要恢复独立 Snippets / Inbox 模块」。
   本版及后续版本不建第二套数据模型 —— Snippet 的「快速复制」由 Prompt 收藏 + 一键复制承载，
   Inbox 的「先存后归类」由新建未分类 Prompt 承载。此裁定为最终结论，不再作为待裁定项。
3. **与 `dsh-prompt@0.4.41` 的边界（R1）**：它是「点选模板插入输入框」，QuickPrompt 是「主面板管理」。
   两者可共存，但用户是否感知重复仍待裁定。
4. **未采用官方封装**：`ctx.storageDomain` / `ctx.remote` / `ctx.configForms` / `ctx.shortcuts`
   的取舍与证据见 `../docs/HOST_PERSISTENCE_CONTRACT.md` §3。
5. **跨进程写**：`storage-json` 无跨进程写锁；本插件以单进程权威为准，双开 DSH 属平台限制。
6. **画布文件名**：Ardot 设计稿文件仍沿用历史命名，不影响交付命名（产品名已统一为 QuickPrompt）。

---

## 7. 一键回滚

```bash
# 备份目录：../backups/desktop-profile-<时间戳>/（package.json / cordis.patch.yml / pnpm-lock.yaml）
# 1) 把备份的 package.json 复制回 C:\Users\Andy\.dsh\profiles\desktop\package.json
# 2) 删除 C:\Users\Andy\.dsh\profiles\desktop\node_modules\quickprompt（这是 Junction，删它不会删工作区源码）
# 3) 重启 DSH
```

工作区里的上一代 bundle 目录与 `tools/verify_client.js` 保留为历史归档，
当前 profile 不再引用它们；改名对照见 `../tools/rename_to_quickprompt.py`。
