# Technical Decisions — 技术决策记录

2026-12-05 · DSH Desktop `0.2.2-rc.5` · 任务 #26 / #27 / #30 交付物 · 与 `AGENTS.md` v2.6 / `DESIGN.md` v2.6 / `DEVELOPMENT_ROADMAP.md` / `docs/SLOT_CONTRACT.md` / `docs/HOST_PERSISTENCE_CONTRACT.md` 配套

**v2.6 修订（2026-12-05）**：补入 D17–D22，兑现 `AGENTS.md` §0-2、`DESIGN.md` §8-3、`quickprompt/CHANGELOG.md` 对此文件「已新增 D17–D22」的引用；同时把被 v2.6 本机实证推翻的 D6 / D7 / D10 / D11 / D12 / D14 的决策状态与备注按事实修正。**D1–D16 决策正文保留不改**，修正只落在「状态」与「备注」两列，便于追溯。

状态：**已定** = 有官方依据且不再变更；**待定** = 需运行时复核 / 用户裁定；**待验证** = 决策已做但未在真实运行时跑通；**已修正** = 原决策被后续实证推翻，见对应新决策。

| # | 决策 | 状态 | 依据 | 备注 / 待办 |
|---|---|---|---|---|
| D1 | 运行时目标锁定 **Desktop profile `0.2.2-rc.5`**，不是 CLI 的 `web` / 新建 `demo` profile | **已定** | 官方 `reference` 桌面应用章节 + 本机实测 | CLI 与 Desktop 不共享插件激活；所有安装验证必须落在 `profiles/desktop` |
| D2 | 插件形态 = npm 包 + `package.json` 的 `dsh.bundle` + `cordis.patch.yml` + 入口模块；Client 侧产出 `lib/client.js` | **已定** | 官方 `develop/basic/publish` | 需声明 `engines.dsh` 兼容 `0.2.2-rc.5` |
| D3 | 注册新行使用**全新 id**；不以 `id` 覆盖现有行 | **已定** | 官方：patch 替换整行 config；本机已有 17 个 bundle；catalog 明确 fresh id additive | `sidebar.panellist` 的 id 与 `main` 的 key 必须一致，且不得用 `conversation`；v2.6 该 id 统一为 `quickprompt` |
| D4 | 侧栏注册走**原生 `sidebar.panellist`**（`list`/`root`/`replaceRisk: none`），`dsh-better-sidebar` service 仅作可选项 | **已定** | 本机提取的 `slot-catalog.ts` | catalog 已确认原生路径可用且无替换风险；R2 不再是 PHASE 1 阻塞项 |
| D5 | 与已装 `dsh-prompt@0.4.41` 的边界 | **待定** | 本机实测 | 建议共存并明确分工，见 R1；仍需用户裁定 |
| D6 | 权威数据 = Host entry + 生成的 `ctx.remote.<namespace>`；Client 只投影；偏好走 `ctx.configForms`；视图状态走 registration `store` | **已定 / v2.6 部分修正** | `subsystems/web-client`、`ui-settings/README.md`；v2.0 修订 | **v2.6 修正**：`ctx.remote` 与 `configForms` 两个具体通道均未采用，见 D17 / D18 / D21；「Host 唯一权威、不引入 IndexedDB / Dexie」红线不变 |
| D7 | 主题跟随宿主 `light`/`dark`/`system`；只消费 `--dsw-alias-*`；不写死色值、不做主题开关 | **已定** | `ui-theme/README.md`、`docs/web-styling.md` | **v2.6 已核验**：枚举随包 token sheets 得 148 个真实 alias，`--dsw-alias-state-error-primary` 用于占位符高亮；臆造的 `--dsw-alias-border-base` 已删除（D20）。三主题实测仍待运行时 |
| D8 | 响应式断点 1024 / 768 / 400；快捷键 `Mod+Shift+Comma` 六 profile 默认值 | **已定** | `ui-layout/README.md`、`shortcuts/README.md` | 平台实际投递待运行时验证；v2.6 用标准 `keydown` 实现（D21） |
| D9 | 分页 / 分类管理 / 单页新建表单 / 仅 `text` 长文本变量 / 循环任务 = 插件自有业务逻辑 | **已定** | 用户确认 v2.1–v2.5；不依赖未验证 DSH API | 见 `AGENTS.md` §4.1.1–4.1.3、§4.2、§4.5.1；v0.2.0 已落盘 `quickprompt/src/core.js` |
| D10 | JSON 导出走 feature-owned exact Fetch route；导入走 Host Remote 方法 + Host 侧校验 | **已定 / v2.6 修正** | `subsystems/web-client` | **v2.6 修正**：改为 prefix route `/_dsh/quickprompt` 下挂 `GET /export` / `POST /import`，Host 侧独立 `validateState` + 合并，见 D18。导入的文件选择交互在 DSH renderer 中仍未验证 |
| D11 | 安装与验证方式：通过 **Desktop 内置 CLI / 插件市场**写入 `profiles/desktop` | **已批准并完成（v2.6）** | 官方 `reference`；本机 `.bin` 无 `dsh`，内置 CLI 在 `app.asar` / `resources/runtime` | 用户已明确授权；改前备份 `backups/desktop-profile-20261205-194146/`（`package.json` / `cordis.patch.yml` / `pnpm-lock.yaml`）；GBK 编码的 `cordis.patch.yml` 未改动；已装 `quickprompt` 依赖 + bundle 行 + Junction |
| D12 | Client slot 契约以本机 `app.asar` 内的 `slot-catalog.ts` 为准（官方声明即 `cordis_inspect what:"client"` 提供给模型的数据） | **已定（静态已获取）** | 任务 #27 提取；`docs/SLOT_CONTRACT.md` | **v2.6 澄清**：用户回贴的 `cordis_inspect what:"client"` 输出是**编译期 slot 目录**（`CLIENT_SLOT_API`），不是 live occupant 快照；动态 occupant 仍待真实窗口确认 |
| D13 | 完成判定遵循 `AGENTS.md` §11 / `DESIGN.md` §9：**真实 DSH 运行时验证前不得报完成**，不用独立浏览器测试替代集成测试 | **已定** | 项目自有红线 | 所有 PHASE 1–8 任务适用；离线 67/67 PASS **不等于**完成 |
| D14 | **主面板不假设 Session binding**：`main` 是 `keyed`/`root`，ownerProps 为空，除保留 key `conversation` 外无 Session 绑定 | **已定** | `slot-catalog.ts` 的 `main` 条目 | **v2.6 修正**：业务状态走 D18 的同源 HTTP 桥，不再写「一律走 Host Remote」；设计稿 01–10 / N1–N2 已按此复核 |
| D15 | 全局搜索浮层注册 `shell.overlay`（`list`/`root`/additive/click-through）；**绝不注册 `root`** | **已定** | `slot-catalog.ts` 的 `shell.overlay` / `root` 条目 | 用新 id `quickprompt-palette`，并显式开启 pointer events（D21） |
| D16 | 侧栏图标组件接收 ownerProps `size` / `active`；中文 label 用 `() => string` thunk 支持本地化 | **已定** | `slot-catalog.ts` 的 `sidebar.panellist` 条目 | 影响 PHASE 1 / PHASE 2 图标与文案实现；v0.2.0 的 `SidebarIcon` 已实现 |
| D17 | **权威数据源 = Host entry 唯一持有 `~/.dsh/storages/quickprompt.json`**；Client 只持投影；禁止 IndexedDB / Dexie / localStorage | **已定（待真实运行时验证）** | 契约报告 §1-1 / §1-3 / §1-8、§2.1；`dsh-prompt/lib/index.js` 文件头实证 | 取代 D6 的具体通道描述；落盘位置与官方 `storages/<name>.json` single 布局同目录；`cordis.patch.yml` 不承载业务记录 |
| D18 | **Client↔Host 通信走同源 HTTP 桥**：`ctx.effect(() => ctx.webServer.register({ kind:'prefix', path:'/_dsh/quickprompt', handler }))`；端点 `GET/POST /state`、`GET /export`、`POST /import`；Host 侧独立校验 + 同源围栏 + 2 MiB body 上限 | **已定（待真实运行时验证）** | 契约报告 §1-2 / §1-4、§2.2 / §2.3；`dsh-prompt` 逐字对齐的实证写法 | 取代 D6 的 `ctx.remote.<namespace>` 与 D10 的「exact route + Host Remote 方法」。`ctx.remote` 是 Typert 构建期生成式，本机 5 个第三方插件无一使用，linked bundle 缺 generator 工具链；Host 不可达时 Client 转只读，禁止写回 |
| D19 | **Client plugin object 形态硬规则**：`exports.inject = ['slots']` 静态数组；三 seat 全部经 `ctx.slots.inject(slot, cb)`；禁止函数形态 `inject`、禁止 `ctx.effect` 包裹、禁止向未声明 slot 直接 `register` 兜底、禁止 `priority` 选项 | **已定（静态断言 + VM 验证通过）** | `cordis/lib/index.js` 的 `Inject.resolve`；`client-runner/src/client/{runtime,guard,registry}.ts`；`docs/SLOT_CONTRACT.md`；`tools/verify.cjs` §7 | 这是上一代插件「重启后侧栏不显示」的**真正根因**：函数形态 `inject` 被 `Inject.resolve` 归一化为 `{}`，guard 拒绝 `ctx.slots`；直接 `register` 到未声明 slot 会抛错 |
| D20 | **样式只消费随包真实存在的 `--dsw-alias-*`**：枚举得 148 个；占位符高亮用 `--dsw-alias-state-error-primary`；禁止 hex / named colour / 自建色板 / 臆造别名 | **已定（静态验证通过）** | 随包 token sheets；`AGENTS.md` v2.6 §0-3；`tools/build.cjs` 构建期断言 | 解掉 `DESIGN.md` §8-2；臆造的 `--dsw-alias-border-base` 已删除；`light`/`dark`/`system` 三态实测仍待运行时 |
| D21 | **偏好 / 快捷键 / 命令面板的实现取舍**：偏好存 Host state 的 `prefs` 段；快捷键用 React `useEffect` + 标准 `keydown`（`Mod+Shift+Comma` / `Esc`）；`shell.overlay` 外层 `pointerEvents:'none'`、遮罩与面板 `'auto'` | **已定（待运行时验证）** | 契约报告 §1-5 / §1-6 / §1-7、§3；`dsh-ws-recency` / `dsh-prompt` 双先例 | `ctx.configForms` / `ctx.shortcuts` API 已核验但本机无第三方调用先例，避免引入未验证服务依赖；平台实际投递与窄态布局待验证 |
| D22 | **交付形态与验证门槛**：linked bundle 用纯 JS 片段 + 零依赖 `tools/build.cjs` 拼成单文件 `lib/client.js`；Host 用 `node:fs` 原子写 + 写入串行链 + `.bak` 上一版；`tools/verify.cjs` 67 项离线验证全 PASS；但按 D13，**真实 DSH 窗口渲染通过前一律不报完成** | **已定（离线通过 / 运行时未完成）** | 契约报告 §3；`quickprompt/README.md`；`AGENTS.md` §11、`DESIGN.md` §9 | `@deepseek-ai/dsh-storage-domain` 在 linked bundle 中 `require.resolve` 实测 `MODULE_NOT_FOUND`；4 项已知偏离集中在契约报告 §3「已知偏离」；**v0.2.1 起离线验证升级为 79 项** |
| D23 | **React hooks 归属规则**：持有 `useState` / `useEffect` / `useRef` 的辅助函数**不得被直接调用**，必须作为组件以 `e(Component, props)` 渲染；所有组件的 hooks 必须在任何提前 `return` 之前 | **已定（v0.2.1 修复 + 回归验证）** | 用户实测「Add variable 白屏」；React *Rendered more hooks than during the previous render*；`tools/verify.cjs` §7B | 根因：`qpTextarea` 被直接调用且其 hooks 计入父组件，`variables.map` 从 0→1 时 hook 数变化 → 整棵面板树卸载。修复：`QpTextarea` 组件 + element 工厂、`CommandPalette` / `PromptDetail` 提前 return 后移。**无状态 React stub 抓不到此类错误**，故 §7B 改用按调用序号存取的带状态 stub，并附敏感性反向验证 |
| D24 | **变量模型边界**：保留显式 `variables[]`（仅 `text` 长文本）与 `{{name}}` 语法；字段名可从模板未声明占位符推导（`qpNewVariable`），但拒绝空名 / 重名 / 非 text；渲染是纯占位符替换，不做表达式求值、不二次解析值里的 `{{` | **已定（v0.2.1）** | 用户 v2.1–v2.5 需求；参考 `jonathanbertholet/promptmanager` `ARCHITECTURE.md` §Variables | **不照搬**参考项目「变量不存数据模型、只在插入时填值、变量名限 ASCII」——那会推翻「同一界面完成变量设置」与中文变量名；只借鉴「从模板推导字段」「重复名一个字段替换全部位置」「不是模板表达式引擎」 |

---

## 实测带来的方案修正

1. `DEVELOPMENT_ROADMAP.md` v1.0 写「无 DSH 运行时」是错的 → 实测 Desktop `0.2.2-rc.5` 正在运行，真实约束是 Desktop 隔离 + 无 DSH 直连控制通道。
2. v1.1 把 live slot tree / catalog 列为硬阻塞 → **#27 已从 `app.asar` 提取到官方静态 catalog**，slot key 的契约不确定性消除，PHASE 1 可以据此定稿注册代码；剩余只是运行时动态 occupant 复核。
3. 新增 D14：此前设计规范默认主面板在会话上下文里，实测 `main` 除 `conversation` 外无 Session binding，需修正。
4. 新增两项此前未知的风险：`dsh-prompt` 功能重叠、`dsh-better-sidebar` 可能改变侧栏注册路径；D4 已按 catalog 裁定走原生路径，R2 降级为可选。
5. 解锁条件由 6 条收敛到：工程骨架、代码开发能力、安装批准、4 项运行时确认。
6. **v2.6 · D11 解除**：用户明确授权改动 `profiles/desktop`，改前已备份三个文件，GBK patch 未动，Junction 与 bundle 行已装配完成。此项不再是未决项。
7. **v2.6 · D17–D18 修正通道**：`ctx.remote.<namespace>` 是构建期生成式 API，本机 5 个第三方插件无一使用；`@deepseek-ai/dsh-storage-domain` 在 linked bundle 中解析失败。Host 权威 + 同源 HTTP 桥是本机唯一被实证跑通的落法，PHASE 0 最后一项硬阻塞解除。
8. **v2.6 · D19 纠正上一代排障结论**：此前把「`dsh.client.inject` 悬空依赖」「`order:900` 过靠后」当作侧栏不显示的根因是误判；对照 `dsh-english-studio` 最简 manifest 后推翻。真正根因是函数形态 `inject` 被归一化为 `{}` → guard 拒绝 `ctx.slots`，加上「直接 register 兜底」会抛错。
9. **v2.6 · D20 纠正颜色**：`--dsw-alias-border-base` 是臆造别名，且旧代码存在 hex 兜底；枚举随包 token sheets 后改为 `--dsw-alias-border-l2`，`--dsw-alias-state-error-primary` 承担占位符高亮，全部 hex / named colour 移除并加入构建期断言。
10. **v2.6 · 编译期目录 ≠ live tree**：用户回贴的 `cordis_inspect what:"client"` 输出是 `slot-catalog.ts` 生成的 `CLIENT_SLOT_API` 编译期目录，不能作为「当前占用」快照；D12 措辞据此澄清。

## 已解除的阻塞（v2.6）

| 原阻塞 | 解除依据 | 产物 |
|---|---|---|
| D11 安装批准 | 用户显式授权 + 改前备份 | `backups/desktop-profile-20261205-194146/` |
| D7 变量高亮语义别名 | 148 个真实 alias 枚举 | `AGENTS.md` §0-3、`tools/build.cjs` 断言 |
| D10 Host 侧业务数据落盘方式 | 本机 `app.asar` + 同 profile 已运行插件双证 | `docs/HOST_PERSISTENCE_CONTRACT.md`（8 条结论）、D17–D18 |
| PHASE 0 最后一项硬阻塞 | 同上 | `AGENTS.md` v2.6、`DESIGN.md` §8-3 |
| 侧栏不显示的根因 | `Inject.resolve` / guard / registry 源码 | `docs/SLOT_CONTRACT.md`、D19 |
| R3 是否恢复独立 Snippets / Inbox | 用户 2026-12-05 明确裁定「不要恢复」 | v0.2.1 起永久关闭；Snippet → Prompt 收藏 / 一键复制，Inbox → 快速新建未分类 Prompt |
| 侧栏插件行真实可见 | 用户重启 DSH 后确认 `QP` 行出现 | D19 装载修复 + `profiles/desktop` 装配在真实进程生效；主面板与其余交互仍待实测 |
| Add variable 白屏 | `QpTextarea` 组件隔离 hooks + 提前 return 后移 | `quickprompt/CHANGELOG.md` v0.2.1、D23、`tools/verify.cjs` §7B |

## 未决清单（按优先级，v2.6 / v0.2.1）

1. **真实 DSH 窗口渲染**：侧栏 `QP` 行**已确认出现**；**主面板 / 三 seat / 命令面板 / Add variable 交互 / 模板编辑切换仍待实测** —— D13 红线，未通过前整个项目不得报完成
2. `~/.dsh/storages/quickprompt.json` 在真实 Host 进程中的读写、`.bak` 生成与重启后持久化
3. `GET/POST /state`、`GET /export`、`POST /import` 在 DSH renderer 同源围栏下的实际表现；Host 不可达时只读保护
4. `light` / `dark` / `system` 三主题与 1024 / 768 / 400 窄态布局实测
5. `Mod+Shift+Comma` 平台投递、`Esc` / `↑↓` / `Enter` 键盘导航、导入文件选择交互
6. 大数据集（2,000 Prompts / 1,000 Tasks）响应性能
7. R1 — 裁定与 `dsh-prompt@0.4.41` 的用户感知边界（用户裁定）
8. 运行时动态 occupant 快照（目前只有编译期 catalog，见 D12）
9. R2 — 是否改用 `dsh-better-sidebar` service（已非阻塞，可选优化）
10. ~~R3 是否恢复独立 Snippets / Inbox~~ → **已裁定关闭，见「已解除的阻塞」**
