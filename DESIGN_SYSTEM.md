# DESIGN_SYSTEM.md · QuickPrompt 设计规范

> **文档定位**：QuickPrompt 插件的**唯一设计规范**。所有 UI 相关的创建、修改、美化、故障修复，**必须先查阅本文档**；颜色、尺寸、字体、按钮、圆角、阴影等设计决策，一律以本文档定义的令牌（token）为准，不得引入字面色值或自造 token。
>
> **版本**：v1.7（2026-12-06 · 新增 §10.4 变量自动补全；v1.6 · §10.3 就地标红 + 输入法红线；v1.5 · 实时预览；v1.4 · §6.1.1 多选模态；v1.3 · §3.1 统一选中态、§10.2 未完成视图）
> **依据**：
> - Fluent 2 设计语言：https://fluent2.microsoft.design/
> - DSH 宿主主题令牌：随包 `@deepseek-ai/dsh-client-ui-theme/src/styles/`（`base.css` / `corner-shape.css` / `focus.css` / `shadow.css` / `design-platform.css`），已从本机 `app.asar` 只读提取核对，全部 `--dsw-alias-*` 均确认为**官方真实定义**（非臆造）。
> - 宿主安装方：部件自动继承 `--dsw-font-family` 与 `corner-shape: superellipse(1.5)`。

---

## 1. 设计原则（Fluent 2 → QuickPrompt）

| 原则 | 落地 |
|---|---|
| **层级（Hierarchy）** | 内容底色 → 卡片层 → 浮层（弹层/命令面板/Toast）三级；浮层用阴影 + 发丝描边与书面分离 |
| **密度（Density）** | 侧栏工具面板采用**紧凑密度**：基础控件高度 32px（medium），小控件 28px，按钮同时提供 40px 大号（hero/空状态 CTA） |
| **圆角（Corners）** | 遵循宿主 `corner-shape: superellipse(1.5)`；半径只取四档 `xs 4 / sm 8 / md 12 / lg 16`（对应 `--dsw-radius-*`） |
| **颜色（Color）** | 只消费宿主语义 token（`--dsw-alias-*`），跟随宿主 `light / dark / system`；不写 hex / named colour / 自建色板 / `var(..., #fallback)` |
| **焦点（Focus）** | 键盘导航显示 2px 焦点环（宿主 `--dsw-focus-ring-color`，默认品牌蓝）；指针操作由宿主 `input-modality` 机制隐藏 |
| **运动（Motion）** | 微交互 120ms ease（hover / active）；浮层开合 200ms ease；无装饰性动画 |
| **一致性（Consistency）** | 同一语义只用一个 token；同类控件尺寸、圆角、间距全局唯一；改设计先改本文档表，再改代码 |

---

## 2. 组件尺寸与间距总表

间距基准 **4px**：`4 / 8 / 12 / 16 / 20 / 24 / 32`。

| 组件 | 高度 | 水平内边距 | 圆角 | 说明 |
|---|---|---|---|---|
| 按钮（medium，默认） | 32px | `0 12px` | `xs 4px` | 行内基线 |
| 按钮（small） | 28px | `0 10px` | `xs 4px` | 图标按钮 / 紧凑动作 |
| 按钮（large） | 40px | `0 16px` | `sm 8px` | 空状态 CTA / 主入口 |
| 输入框（input） | 32px | `0 12px` | `xs 4px` | 单行 |
| 文本域（textarea） | 最小 64px | `8px 12px` | `sm 8px` | 多行长文本（变量值/模板） |
| 下拉（select） | 32px | `0 12px` | `xs 4px` | 同输入框 |
| 标签/筛选 Tag | 28px | `0 12px` | **`xs 4px`** | Fluent 2 Tag 为方形；选中态 Accent 填充 |
| 列表行（row） | 内容 + `8px 12px` | — | `sm 8px` | hover 淡底色 |
| 卡片（card） | 自适应 | `16px` | `sm 8px` | 内容分区 |
| 模态确认（modal） | 自适应 | `20px` | `md 12px` | 阻断弹窗 |
| 命令面板（palette） | 内容，≤60vh | `8px` | `md 12px` | shell.overlay 浮层 |
| Toast | 内容 | `10px 14px` | `sm 8px` | 短暂提示 |
| 空状态 | — | — | — | 图标 32px + 标题 16/600 + 描述 12 |
| 侧栏图标（sidebar row） | `26×26` | — | `5px` | 品牌色底 / 激活反转 |
| 滚动条 | 宽 `8px` | — | thumb `4px` | 宿主 token |

---

## 3. 配色规范（全部映射宿主 token）

| 语义 | Token（定义于宿主） | 用途 |
|---|---|---|
| **底色 / 画布** | `--dsw-alias-bg-base` | 插件主面板画布 |
| **层级背景** | `--dsw-alias-bg-layer-1` | 卡片 / 面板 / 弹窗表面 |
| **嵌套层背景** | `--dsw-alias-bg-layer-2` | 代码预览、占位高亮底、嵌入式信息区 |
| **再嵌套** | `--dsw-alias-bg-layer-3` | 深层嵌套（极少用） |
| **卡片面** | `--dsw-alias-card-fill` | 列表卡片、详情卡（与 layer-1 同级语义） |
| **卡片 hover** | `--dsw-alias-card-fill-hover` | 卡片悬停 |
| **主前景（正文）** | `--dsw-alias-label-primary` | 标题、主要文字、按钮文字 |
| **次前景** | `--dsw-alias-label-secondary` | 描述、辅助说明 |
| **三级前景** | `--dsw-alias-label-tertiary` | 弱化文字、占位符（placeholder） |
| **说明文字** | `--dsw-alias-label-caption` | 注释、页脚、小字 |
| **弱化文字** | `--dsw-alias-label-dimmed` | 禁用/次要元信息 |
| **反色文字（on-accent）** | `--dsw-alias-label-primary-inverted` | Accent 填充上的文字（主按钮/选中标签） |
| **品牌色 / Accent** | `--dsw-alias-brand-primary` | 品牌强调、激活标识、侧栏图标 |
| **主按钮填充** | `--dsw-alias-button-primary-fill` | Primary 按钮底（同 Accent 族） |
| **主按钮 hover** | `--dsw-alias-button-primary-hover` | Primary 按钮悬停 |
| **主按钮按下** | `--dsw-alias-interactive-bg-active` | 按下态（通用） |
| **悬停底色** | `--dsw-alias-interactive-bg-hover` | 列表行 / 次要按钮 / Tag 悬停 |
| **Accent 背景悬停** | `--dsw-alias-interactive-bg-hover-accent` | Accent 填充区的 hover 强反馈 |
| **危险悬停底** | `--dsw-alias-interactive-bg-hover-danger` | 危险按钮悬停底 |
| **边框 1（细）** | `--dsw-alias-border-l1` | 分隔线、弱边框 |
| **边框 2（默认）** | `--dsw-alias-border-l2` | 控件描边、卡片描边 |
| **边框 3（强）** | `--dsw-alias-border-l3` | hover 描边、强调分隔 |
| **边框 4（发丝）** | `--dsw-alias-border-l4` | elevation stroke 发丝描边 |
| **选中边框** | `--dsw-alias-border-selected` | 输入框 / 选中态 focus 描边 |
| **成功** | `--dsw-alias-state-success-primary` | 完成、成功提示 |
| **警告** | `--dsw-alias-state-warn-primary` | 提醒、折中信息 |
| **错误** | `--dsw-alias-state-error-primary` | 错误、危险、删除、占位符高亮 |
| **业务强调（焦点色）** | `--dsw-alias-state-business-primary` | 焦点环默认色（宿主 focus.css） |
| **遮罩** | `--dsw-alias-bg-mask-drop` | 模态遮罩 |
| **浮层背景** | `--dsw-alias-bg-overlay` | 命令面板等浮层底 |
| **Toast 底 / 字** | `--dsw-alias-toast-bg` / `--dsw-alias-toast-label` | 短暂提示 |
| **Tooltip 底 / 字** | `--dsw-alias-tooltip-bg` / `--dsw-alias-tooltip-label` | 悬浮提示（若用） |
| **滚动条** | `--dsw-alias-scrollbar-bg-l1` / `-l2` / `--dsw-alias-scrollbar-hover-l1` / `-l2` | 滚动轨道 / 滑块 |

> **硬规则**：颜色只允许以上表为单位，任何一处 `--dsw-alias-*` 之外的色值（hex、`rgb()`、单词色名、`var(--dsw-alias-*, #xxx)` 兜底）一律不允许。现有构建断言（`tools/build.cjs`）与 `tools/verify.cjs` §2 的 token 白名单会拦截违规。

### 3.1 选中态（Selection）——全插件统一

**选中 = 浅灰底 + 正常文字色，不用品牌色填充。** 这是本插件所有「选中某一项」场景的唯一效果，新增任何可选中列表（列表行、日历日期、未来的树/表格）都必须复用，不得自造高亮色。

| 属性 | 值 | 说明 |
|---|---|---|
| 选中背景 | `--dsw-alias-interactive-bg-active` | 中性浅灰，随 `light / dark` 自动切换；品牌色只留给主按钮与焦点环 |
| 选中文字 | `--dsw-alias-label-primary`（保持原色） | **不反白**——反白只在「品牌色填充」时使用 |
| 未选中背景 | `transparent` | 不做斑马纹 |
| hover（未选中） | `--dsw-alias-interactive-bg-hover` | 比选中态浅一档，两者可区分 |
| hover（已选中） | 保持选中色 | 不再叠加，避免闪动 |
| 焦点环 | `2px --dsw-focus-ring-color` + `offset 2px` | 与选中态正交：选中≠聚焦 |

已落地位置：`PromptsView` 列表行（`QP_C.active`）、待办日历日期格、命令面板当前项。**反例**：用 `--dsw-alias-button-primary-fill`（品牌蓝）填充选中项 —— 会和主按钮抢注意力，且在深色主题下与背景对比失真。

---

## 4. 字体与字号规范

### 4.1 字体族
- 使用宿主变量：`var(--dsw-font-family)`（= Segoe UI → PingFang SC / 微软雅黑 栈，宿主在 `base.css` 定义），插件**不加载自字体**。
- 代码 / 模板文本：`var(--ds-font-family-code)`（SF Mono / JetBrains Mono / Consolas 栈）。
- 数字 / 时间：同正文，必要时 `font-variant-numeric: tabular-nums`。

### 4.2 字号阶梯（Type Ramp，紧凑密度）

| Token 名 | 字号 | 字重 | 行高 | 用途 |
|---|---|---|---|---|
| `--qp-text-caption` | 10px | 600 | 1.4 | 段标签（uppercase + `letter-spacing:0.8px`）、版本徽标 |
| `--qp-text-control` | 12px | 400 | 1.4 | 按钮、输入、下拉、Tag、列表行、Toast |
| `--qp-text-control-strong` | 12px | 600 | 1.4 | 列表行标题、命令面板条目名 |
| `--qp-text-body` | 14px | 400 | 1.6 | 描述、说明、空状态副文案 |
| `--qp-text-body-strong` | 14px | 600 | 1.6 | 小节小标题 |
| `--qp-text-subtitle` | 16px | 600 | 1.5 | 页面标题、面板标题、空状态标题、模态标题 |
| `--qp-text-title` | 20px | 600 | 1.4 | 大标题（主面板页头，若用） |
| 空状态图标 | 32px | — | 1 | 装饰图标 |

### 4.3 字体颜色
一律取 §3「文字」行：正文 `label-primary`、次 `label-secondary`、弱 `label-tertiary`、占位符 `label-tertiary`、Accent 上 `label-primary-inverted`、错误 `state-error-primary`。

---

## 5. 圆角 / 阴影 / 焦点规范

| 类别 | Token | 值 | 应用 |
|---|---|---|---|
| 圆角 xs | `var(--dsw-radius-xs)` | 4px | 按钮、输入、下拉、Tag、徽标 |
| 圆角 sm | `var(--dsw-radius-sm)` | 8px | 卡片、列表行、文本域、Toast、内嵌预览 |
| 圆角 md | `var(--dsw-radius-md)` | 12px | 模态、命令面板、主面板外壳圆角（若用） |
| 圆角 lg | `var(--dsw-radius-lg)` | 16px | 大浮层、空状态卡片（若用） |
| Tag 胶囊 | `999px` | — | 仅用于「颜色点」圆形标记，不做 Tag 形状 |
| 阴影 1 | `var(--dsw-shadow-lv1)` | 0 2px 4px rgba(0,0,0,.05) | 卡片悬停抬升 |
| 阴影 2 | `var(--dsw-shadow-lv2)` | 0 4px 12px rgba(0,0,0,.02) + 0 2px 8px rgba(0,0,0,.04) | 下拉 / Popover |
| 阴影 3 | `var(--dsw-shadow-lv3)` | 0 0 1px rgba(0,0,0,.2) + 0 12px 32px rgba(0,0,0,.08) | 高优先级浮层 |
| 浮层发丝描边 | `var(--dsw-elevation-stroke)` | 0 0 0 0.5px var(--dsw-elevation-stroke-color) | 所有浮层配 `border:0`，避免占布局 |
| 面板阴影 | `var(--dsw-elevation-panel)` | stroke + 淡柔光 | 命令面板 |
| 凸显阴影 | `var(--dsw-elevation-prominent)` | stroke + 强柔光 | 模态确认框 |
| 焦点环 | `var(--dsw-focus-ring-color)`（默认 `state-business-primary`） | `outline:2px solid <色>; outline-offset:2px` | 键盘 :focus-visible |
| 焦点环宽度 | `var(--dsw-focus-ring-width)` | 2px | 宿主全局已声明 |

> 宿主 `focus.css` 已对 `html[data-input-modality='pointer']` 下非读写控件隐藏焦点环，插件**不得覆盖**该行为。

---

## 6. 按钮规范

### 6.1 变体（Variant）

| 变体 | 类名 | 填充 | 描边 | 文字 | hover | 用途 |
|---|---|---|---|---|---|---|
| **Primary（Accent）** | `.qp-btn-primary` | `button-primary-fill` | 无 | `label-primary-inverted` | `button-primary-hover` | 主操作（创建、保存、确认、导入需二次确认的「合并」） |
| **Outline（默认）** | `.qp-btn` | 透明 | `border-l2 1px` | `label-primary` | `interactive-bg-hover` | 次级操作（取消、导出、筛选动作） |
| **Subtle（静默）** | `.qp-btn-quiet` | 透明 | 无 | `label-primary` | `interactive-bg-hover` | 行内轻操作、图标按钮 |
| **Danger（危险）** | `.qp-btn-danger` | 透明 | 无 | `state-error-primary` | `interactive-bg-hover-danger` | 删除、重置、破坏性确认 |

> 模态确认框的破坏性主操作：`primary` + `danger` 组合 → 填充 `state-error-primary`、文字 `label-on-color`、hover `interactive-bg-hover-danger`。

### 6.1.1 多选模态（三按钮确认）

当一个操作有多种破坏范围可选时（循环待办删除：仅当前日期 / 全部循环日期 / 取消），模态改用 `actions` 数组渲染多按钮，按钮语义分配固定：

| 顺序 | 动作 | 变体 | 理由 |
|---|---|---|---|
| 1 | 取消 | Subtle（quiet） | 无副作用，视觉最轻 |
| 2 | 删除全部循环日期 | Danger | 影响范围最大的破坏性操作 |
| 3 | 仅删除当前日期 | Primary | 用户最常选的安全路径 |

- 每个按钮执行后**自动关闭弹窗**，调用方不需要额外 dismiss；
- 按钮区 `flex-wrap: wrap`，窄面板（< 768px）下允许换行，不做横向滚动；
- 弹窗正文必须给出判断所需的上下文：名称 + 循环规则摘要 + 操作日期（含星期）。
- 两按钮模态（确认/取消）保持 §6.1 原形态不变；不要为普通确认引入第三个按钮。

### 6.2 尺寸

| 尺寸 | 高度 | 内边距 | 圆角 | 应用 |
|---|---|---|---|---|
| small | 28px | `0 10px` | xs | 图标按钮 / 紧凑动作 |
| medium（默认） | 32px | `0 12px` | xs | 绝大多数 |
| large | 40px | `0 16px` | sm | 空状态 CTA |

### 6.3 状态
- `:disabled`：`opacity:0.4; cursor:not-allowed`。
- 按下态：`interactive-bg-active`（Primary 用 `button-primary-hover` → 按下 `interactive-bg-active`）。
- 焦点：见 §5 焦点环；`transition: background-color 120ms ease, border-color 120ms ease`。

---

## 7. 表单控件规范

| 控件 | 高度/尺寸 | 圆角 | 描边 | 背景 | 文字 |
|---|---|---|---|---|---|
| input | 32px | xs | `border-l2`；focus `border-selected` | `bg-base` | `label-primary` |
| textarea | min 64px | sm | 同上 | `bg-base` | `label-primary` |
| select | 32px | xs | 同上 | `bg-base` | `label-primary` |
| 标签/筛选 Tag | 28px | xs | `border-l2` | 透明 | `label-secondary` |
| Tag 选中 | 28px | xs | 无 | `button-primary-fill` | `label-primary-inverted` |
| placeholder | — | — | — | — | `label-tertiary` |
| 变量占位符（`{{name}}` 高亮） | 行内 | xs | — | `bg-layer-2` | `state-error-primary` |

- 文本域自动增高逻辑（`QpTextarea`）：行高 20px，`min 3 / max 12` 行。**不改变 hooks 归属**。

---

## 8. 布局与响应式

- 主面板宽度跟随宿主侧栏，内容区结构性 padding：`16px`（桌面基线）/ `12px`（窄态 400px）。
- 结构层级：**页头**（标题 16/600 + 操作按钮）→ **内容区**（列表/表单）→ **固定底部分页栏**（高度 40px）。
- 列表：单行行高 ≥ 36px（内容 12px + `padding 8px 12px`），行 hover `interactive-bg-hover`，行间间距 `4px`。
- 浮层：命令面板宽 `560px`、`max-height 60vh`、`radius md`、`elevation-panel`；模态 `min(420px, 90%)`、`elevation-prominent`。
- 响应式断点：沿用宿主 `1024 / 768 / 400`；≤400 时隐藏描述性文字、按钮降级为图标、分页收窄 `‹ 1/7 ›`。

---

## 9. 图标规范

- 行内图标按钮：`26×26` 热区（按钮 28px）、图标字形 13–16px、圆角 xs。
- 语义图标（编辑/删除/复制等）颜色：正常 `label-secondary`、hover `label-primary`、危险 `state-error-primary`。
- 侧栏行图标（`QP` 徽记）：`26×26`、`radius 5px`、背景 `brand-primary`（激活）/ `bg-layer-2`（未激活）、文字 `label-primary-inverted`（激活）/ `brand-primary`（未激活）。
- 装饰符号（空状态 `◇` 等）：`label-tertiary`，不使用第三方图标库。

### 9.1 状态类图标必须用「实物隐喻」，不用几何图形

用户无法从几何符号推断语义时，必须换成通用图形隐喻（Fluent 2 的 iconography 原则）。列表行的状态图标只承担「状态可读」，不承担装饰：

| 语义 | 规范 | 反例（禁止） |
|---|---|---|
| 置顶（pinned） | **图钉轮廓 + 竖针**，16 viewBox / 渲染 14px；未置顶 = `currentColor` 描边且不填充；已置顶 = `state-business-primary` 填充 | `◉` / `○` —— 会被读成单选按钮，用户看不懂 |
| 收藏（favorite） | 星形：未收藏 `☆`、已收藏 `★` | 圆形、方形等无隐喻符号 |

- 图钉几何：钉帽 `M5.6 2.5 H10.4 V6.3 L12.1 8.6 H3.9 L5.6 6.3 Z`，钉针 `M8 8.6 V13.4`，描边 1.2、`linejoin/linecap: round`。
- 已置顶状态**不再**在标题前加 `[置顶]` 文本前缀——颜色 + 填充已经足够区分，重复标注只会增加噪声。

---

## 10. 组件清单对照（现状 → 规范后）

| 组件 | 当前 | 规范后 |
|---|---|---|
| `.qp-btn` | 12px / 6px 11px / radius 7 / bg layer-1 | 高 32 / `0 12px` / radius xs / 透明 + border-l2 |
| `.qp-btn-primary` | bg brand-primary | bg `button-primary-fill`，hover `button-primary-hover`，按下 `interactive-bg-active` |
| `.qp-btn-quiet` | 透明无边框 | 维持 Subtle：透明、hover `interactive-bg-hover` |
| `.qp-btn-danger` | 仅文字错误色 | 文字 error + hover `interactive-bg-hover-danger` |
| `.qp-input/.qp-select/.qp-textarea` | radius 7 / 无高度锁定 | 高度统一 32 / radius xs（textarea sm）/ focus `border-selected`+焦点环 |
| `.qp-chip` | radius 999 / 11px / 4px 10px | 高 28 / radius **xs** / 12px / `0 12px`；选中 Accent 填充 |
| `.qp-card` | radius 10 / padding 16 | bg `card-fill` / radius sm / padding 16 |
| `.qp-row:hover` | — | hover `interactive-bg-hover` / radius sm |
| 模态 `.qp-confirm` | radius 12 / padding 22 / `elevation-prominent` | padding 20 / radius md / 保持 prominent |
| 命令面板 | — | 宽 560 / 高 ≤60vh / radius md / elevation-panel |
| 焦点（focus-visible） | 2px brand | 2px `--dsw-focus-ring-color`（默认 business-primary），尊重宿主 pointer 抑制 |
| 滚动条 | thumb l2 | thumb `scrollbar-bg-l2` + hover `scrollbar-hover-l2` |

---

### 10.1 日历视图规范（待办 · 日历 tab）

**结构：左侧月历 + 右侧当日明细**（原「今天」tab 已并入此视图，不再单独存在）。沿用 Fluent 2 **MonthPicker** 的网格模型：固定 6 行 × 7 列 = **42 格**，**周一为一周起始**（zh-CN 惯例），跨月日期保留并降透明而不是留空，因此切换月份时面板高度不跳动。

| 元素 | 规格 |
|---|---|
| 分栏（宽） | `display: flex; flex-direction: row`；左 `flex: 1 1 56%`、右 `flex: 1 1 44%`；中间 `0.5px border-l2` 分隔 |
| 分栏（窄，< 768px） | `flex-direction: column`；上为月历（`flex: 0 0 auto`）、下为明细（`flex: 1 1 auto`）；分隔改 `border-top` |
| 网格 | `display: grid`、`grid-template-columns: repeat(7, minmax(0,1fr))`、`gap: 2px` |
| 单元格 | `min-height: 46px`、`padding: 3px 2px`、`radius sm`、`border 1px transparent`（占位避免选中时位移）、内容**水平居中** |
| 日期数字 | 包在 **26×26 圆形**内居中，`13px`、`tabular-nums`、行高 1；今天 / 选中 `700`，其余 `500` |
| 星期表头 | `一 二 三 四 五 六 日`、`11px / 600`、`letter-spacing .5`、**居中**（与日期数字同轴）；周一至周五 `label-secondary`，周六日 `label-tertiary` |
| 月份标题 | `13px / 600 / tabular-nums`，居中，`min-width 96px` 防止月份切换时抖动 |
| 月历头部 | `‹` `›` 图标按钮（上/下月）+ 月份标题 + 「本月 N 项」+ **今天**（Subtle 按钮） |
| 明细头部 | 选中日 `12px / 600`（如「12 月 5 日 · 周六」）+ 「今天」徽标（仅当天）+ 「N 项」+ 右侧 **+ 新建**（Subtle）；背景 `bg-layer-1`，底部 `0.5px border` |

**为什么数字要装在圆里**：数字若左对齐，会和居中的星期表头错开一列宽，视觉上是「歪的」。固定 26px 圆形 + 单元格 `align-items: center` 让每一列的数字轴与表头轴严格重合；同时圆形给「今天」提供了不占据布局的描边载体。

**单元格状态**（全部为宿主 token，无字面色值）：

| 状态 | 单元格填充 | 数字 | 数字圆形边框 |
|---|---|---|---|
| 默认（本月） | transparent | `label-primary` | transparent |
| 跨月日期 | transparent | `label-tertiary` + `opacity .5` | transparent |
| 今天 | transparent | `label-primary`、字重 700 | `1px brand-primary` |
| **选中** | **`interactive-bg-active`（浅灰）** | `label-primary`（**不反白**） | transparent（整格已填充） |
| 选中且是今天 | `interactive-bg-active` | 700 | 仍画 `1px brand-primary`（底已是中性灰，不会糊） |
| hover | `interactive-bg-hover` | — | — |
| 选中 + hover | 保持 `interactive-bg-active`（不再叠 hover，避免闪动） | — | — |
| focus-visible | — | — | `2px --dsw-focus-ring-color`，offset 1px |

> **选中色遵循 §3.1**：选中的日期用中性浅灰（与 Prompt 列表选中行、命令面板当前项完全同一个 token `--dsw-alias-interactive-bg-active`），不反白、不用品牌色填充。品牌色只保留给「今天」的数字圆描边与主按钮。

**事件密度指示**：单元格数字下方最多 **3 个 5px 圆点**（颜色 = 待办颜色别名 `brand/success/warn/error/neutral`），超出显示 `+N`；已完成发生的圆点用 `label-tertiary` 且 `opacity .5`。圆点只表达「有没有、有几件、什么类别」，完整信息在右侧明细。

**当日明细（右侧）**：
- 行：勾选框 + 9px 颜色点 + 标题 12px + 循环标签 10px `brand-primary` 描边徽标 + 时间 11px `tabular-nums` + 编辑/删除图标（与「全部」视图同一行规范，共用 `occurrenceRow()`）。
- 独立滚动：明细区自带 `qp-scroll`，外层容器在日历 tab 下 `overflow: hidden`，避免双滚动条。
- 空态：`qpEmpty('这一天没有待办', '点击其他日期查看，或用上方「+ 新建」添加。')`。

**行为约束**：
1. 点任意格子 = 选中该日，高亮唯一（`aria-pressed="true"`）；点跨月格子会把月份一并切到该日所在月（对齐 Fluent）。
2. 「今天」= 回到当前月并选中今天；`‹`/`›` 只换月，不清空选中日。
3. 右侧 **+ 新建** 以选中日为默认提醒日期（`onNew(calDay)` → `TaskForm.startDate`）。
4. 网格与按日分桶**必须**走 `qpCalendarCells()` / `qpOccurrencesByDay()`（`src/core.js`），不得在视图里手写 `(getDay()+6)%7` —— 周偏移是典型的 off-by-one，两个函数已有单元测试。
5. 面板**惰性求值**：仅当 `view === 'calendar'` 时才展开 42 天发生，其它 tab 不承担这份计算。
6. 旧的 `prefs.taskView === 'today'` 必须迁移到 `calendar`，不得出现空白页签。
7. 无障碍：每个格子是 `button`，`aria-label="YYYY-MM-DD，N 项待办"`。

> **技术选型说明**：没有引入 `@fluentui/react-components`。本插件是 linked bundle（单文件 `lib/client.js`、零 npm 依赖、无打包器），无法加载 React 组件库；因此按 Fluent 2 的**日历设计规范与令牌**手工实现同等交互，视觉与尺寸取自本文档 §2/§3/§5，行为对齐 Fluent MonthPicker。

### 10.2 未完成视图规范（待办 · 未完成 tab）

**语义**：每个待办系列只列出**最早一条未完成的发生**（含已逾期的），一行一系列。这样每日循环的任务不会把列表刷成 30 行几乎相同的内容，"要做什么"始终是一份可执行清单。页签顺序：**日历 / 未完成 / 全部 / 已完成**。

| 元素 | 规格 |
|---|---|
| 顶部提示 | `10px`、`label-tertiary`、行高 1.6：`按提醒日期排序 · 每个待办只列出最早一条未完成 · 逾期标红` |
| 行 | 复用 §10.1 的当日明细行（勾选框 + 9px 颜色点 + 标题 12px + 循环徽标 10px + 日期时间 11px `tabular-nums`），不另造样式 |
| 日期时间 | `MM-DD HH:mm`；**逾期行**整段用 `state-error-primary`，正常用 `label-secondary` |
| 「逾期」徽标 | `10px`、`state-error-primary`、`0.5px border-l2`、`radius xs`、`padding 1px 6px` |
| 排序 | 提醒日期升序，同日按 `dueTime` 升序（无时间视为 `99:99` 排尾） |
| 空态 | `qpEmpty('没有未完成的待办', '新建待办，或在「已完成」里把某条重开。')` |
| 完成动作 | 行内勾选框直接完成该次发生；该系列的下一条未完成会自动补进列表 |

**为什么不按「发生」全部列出**：循环待办的发生是无限的，一张"所有未完成发生"的表既无上限也无优先级。取「每系列最早一条」等价于一份待办清单（GTD 的 next action），逾期项天然排在最前面。

> **实现约束**：语义由 `qpPendingOccurrences(tasks, today)`（`src/core.js`）提供，回看 60 天让逾期项浮现、前看 366 天保证总能取到下一条，并有单元测试锁定「一行一系列 / 逾期优先 / 完成后推进」。

### 10.3 模板编辑器：变量就地标红（新建 / 编辑 Prompt）

`<textarea>` 只能整块一种颜色，**无法给 `{{变量}}` 单独上色**。因此模板编辑器是**两层叠加**：底层镜像负责上色，上层 textarea 负责输入。

| 层 | 规格 |
|---|---|
| 容器 | `position: relative`，宽度 100% |
| 底层镜像 | `position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none`；`aria-hidden`；背景 `bg-base`、边框 `border-l2`；文字 `label-primary`；内容由 `qpHightlightTemplate()` 渲染，`{{变量}}` 用 `.qp-ph`（`state-error-primary` 文字 + `bg-layer-2` 底） |
| 上层 textarea | `position: relative; z-index: 1; background: transparent`；**文字 `color: label-primary`（必须可见）**；`caret-color: label-primary`；边框 `border-l2` |
| 两层共用 | `font-size 12px`、`line-height 20px`、`padding 8px 12px`、`border-width 1px`、`border-radius sm`、`white-space: pre-wrap`、`word-break: break-word`、`box-sizing: border-box`、**`overflow: auto` + 同款 8px 滚动条**、**显式 `font-weight/font-style/font-variant/letter-spacing/word-spacing/text-transform/text-indent/tab-size/direction`** —— 任何一项不一致都会导致文字与高亮错位 |
| 高度 | `行数 × 20 + 18`（上下 padding 16 + 上下边框 2）。写 `+14` 会让编辑框永远溢出 4px、永远挂着 8px 滚动条，而背景层没有 → 可用宽度差约一个字符，光标与红字必然错开 |
| 换行 | 渲染与插入一律使用 `qpNormalizeNewlines(value)`：`<textarea>` 的 `.value` 只返回 LF，存储值若含 CRLF，索引会按行数错位 |
| **变量标记（不是红字）** | 编辑器里的变量用 `.qp-ph-flat` 标示：`padding:0`（零宽度）+ `bg-layer-2` 底 + **红色下划线（`box-shadow: inset 0 -2px 0 state-error-primary`）** + `color: inherit`。文字颜色不变 |
| **禁止「透明文字 + 彩色副本」** | 早期实现让 textarea 文字透明、由背景层绘制红字。实测两层度量无法保证一致（textarea 内部排版与 `div` 不同，中文全角标点尤其明显），偏差虽小但**恒定存在**，会表现为「光标永远偏半格」。任何方案都必须让**光标落在文字所在的同一层**；需要彩色字形时应改用单层可编辑容器，不得再叠加彩色副本 |
| 滚动 | textarea `onScroll` 同步 `scrollTop/scrollLeft` 给底层；`maxRows` 12 行后滚动 |
| 自动撑高 | 与 `QpTextarea` 相同：3 → 12 行，`height = 行数 × 20 + 14` |

**中文输入法红线（必守）**：`compositionstart` 时把 textarea 文字切回 `label-primary` 并隐藏底层镜像；`compositionend` 恢复透明文字与镜像。否则候选字透明，用户组词时看不见自己在打什么——这是该技巧能在中文产品落地的唯一前提，任何重写都必须保留这一对事件。

> 其它约束：`QpTemplateEditor` 的 hooks（`useRef` ×2 / `useState` composing / `useEffect` 撑高）必须留在组件内部，调用方用 `qpTemplateEditor()` 生成**元素**而非直接调用，否则 hook 数量随渲染路径变化会白屏（见 §12 红线）。
>
> 已知取舍：非组词状态下选中文本时看不到字（文字透明），仅见选区底色。接受该取舍以换取"红色变量直接显示在模板里"。

### 10.4 变量自动补全（模板编辑器）

输入 `{{`（半角）或 `｛｛`（全角）在光标处弹出变量列表；选择后插入并补全为 `{{name}}`。

| 项 | 规格 |
|---|---|
| 触发 | **状态判定**：光标是否位于未闭合的 `{{` / `｛｛` 之内（不用按键差值启发式——中文输入法在组词事件里提交，差值判定会整条失效）。组词期间不弹，**`compositionend` 后立即复检**；已闭合、含换行/空白、距开括号 > 60 字符均不触发；`onPaste` 显式抑制 |
| 空列表 | 没有任何变量时**必须仍然弹出**，显示一行引导「输入变量名后按 Enter 新建，例如 {{topic}}」——静默无反应会被读成功能坏了 |
| 锚点 | **跟随光标**：用同字体度量的隐藏镜像测出光标 `offsetTop/offsetLeft`，减 `scrollTop`；右侧越界左移，下方 < 204px 翻到光标行上方 |
| 容器 | `position:absolute`、`z-index 45`、`min-width 200 / max-width 260`、`max-height 200` 内滚动、`padding 4`、`radius sm`、`layer-1` 底、`0.5px border-l2`、`elevation-panel` |
| 列表项 | `padding 6px 8px`、`radius xs`、`12px`；左侧 `{{name}}` 用 `state-error-primary`（与模板内标红一致）；右侧说明 `10px`：已有变量 `text3`「变量」，新建项 `brand`「新建变量 ↵」 |
| 引导行 | 无变量时唯一的行：`11px`、`text3`、不可选（Enter 交还默认行为） |
| 选中态 | `interactive-bg-active`（与 §3.1 全局选中态同一 token，不用品牌色填充） |
| 键盘 | `↑ ↓` 循环移动、`Enter`/`Tab` 选中（必须 `preventDefault`）、`Esc` 仅关闭下拉 |
| 鼠标 | 列表项用 `onMouseDown` + `preventDefault`，防止 textarea 失焦与光标丢失 |
| 插入 | 将「开括号 → 光标」整段替换为半角 `{{name}}`，光标落在 `}}` 之后；全角开括号随之规范化。**光标恢复由选择动作自身调度（0ms + 60ms 两次、带长度校验的重试）**，禁止用 `useEffect([value])` 恢复——残留的待恢复位置会在之后每次编辑把光标拽回，表现为「光标到不了文本最右边」 |
| 新建 | 查询非空且无同名变量时出现「新建变量」，选中即创建，**无二次确认** |

> **红线（Esc 归属）**：面板级 Escape 监听在 window 捕获阶段执行并会消费按键。下拉打开时必须通过 `QP_AC` 桥接让面板处理器**先关下拉再 `stopPropagation`**，否则一次 Esc 会连带关闭整个插件面板——与 §12 的「Esc 泄漏」属同一类问题。

---
## 11. 设计与变更工作流（强制）

1. **任何 UI 改动（样式、组件、间距、配色、字号）先查本文档**；若本文档未覆盖新组件/新状态，先把新条目补进对应表格再实现。
2. 颜色只用 §3 表格；新增 token 必须先到宿主 token sheets 确认 **DEFINED**，再同步进 `tools/verify.cjs` 的 `ALIAS_WHITELIST`，否则构建/验证会拦截。
3. 尺寸、圆角、字号只用 §2 / §4 / §5 的档位值；不得出现 `7px、10px、11px` 等档外值。
4. 修改完成后必跑：`node tools/build.cjs`（18 项断言）+ `node tools/verify.cjs`（92 项，含 token 白名单、无 hex、hooks 顺序、日历网格、未完成语义）。
5. `DESIGN.md`（产品交互/信息架构）与本文档（视觉/组件）分工：交互问题查 `DESIGN.md`，视觉问题查本文档。
6. 违反本文档的改动须在变更说明中写明理由并升级本文档相应条目。

---

## 12. 验证与合规

| 检查项 | 工具 | 状态 |
|---|---|---|
| 无字面色值（hex / 单词色名） | `build.cjs` 断言 + `verify.cjs` §2 | 全绿 |
| 无臆造 `--dsw-alias-*`（白名单校验） | `verify.cjs` §2 `ALIAS_WHITELIST` | 全绿 |
| 无 `--dsw-alias-border-base` | `build.cjs` + `verify.cjs` | 全绿 |
| 无 IndexedDB / localStorage 权威存储 | `build.cjs` | 全绿 |
| hooks 归属 / Add variable 不白屏 | `verify.cjs` §7B | 全绿 |
| 变体/尺寸/焦点环类名 | `build.cjs`（新增 `qp-btn-lg/sm`、focus 环断言） | 全绿 |

> 合规目标：任何一版 UI 改动合并前，`node tools/verify.cjs` 必须保持 **79 PASS / 0 FAIL**（或按新增断言增长且全绿）。

---

*本文档 v1.0 基于 Fluent 2 官方规范与 DSH 宿主真实 token 制定；token 值以宿主随包 `design-platform.css` / `shadow.css` / `base.css` / `focus.css` / `corner-shape.css` 为准，宿主升级导致 token 变更时，本表仅替换 token 名，不改变语义层。*