# QuickPrompt · CHANGELOG

## v0.2.34 — 2026-12-11 · 复制成功后自动清空变量输入（用户反馈）

详情页点击「复制变量内容」或「复制原始模板」成功后，所有变量输入框会被清空，下次填写新内容时不必手动逐个删除。

- **复制内容先算、后清空**：拿到的仍是点击那一刻输入框里的值。
- **只清 `value`，不动 `defaultValue`**：再次复制仍能用保存时的默认值渲染，不会退化成空占位符 `{{name}}`。
- **有内容可清时才提示**：toast 显示「已复制变量内容，变量值已清空」；本来就没填则只显示「已复制变量内容」，避免误导。
- **复制失败不清空**：剪贴板被拒时保留输入，用户还能手动选择复制。

验证：`build` **25** 条断言（新增第 25 条：清空函数只清 `value`、两个按钮都接入）；`verify` **116 PASS / 0 FAIL**（新增用例覆盖两个按钮、默认值保留、二次复制仍有内容、无内容时提示不加"已清空"）。两条守卫均做敏感性反向验证。

## v0.2.33 — 2026-12-06 · 让测试在任意目录都能跑通（无运行时改动）

纯工具链修正：`tools/verify.cjs` 有两条断言检查「本机 DSH profile 是否链接了这个 checkout」。它们只在开发工作区成立，在公开仓库的克隆或 `release/` 副本里必然失败——别人克隆下来跑 `npm test` 会看到 2 FAIL，却无从修复。

改用「不适用则跳过」：

- 新增 `profileLinksHere()`：读取 `~/.dsh/profiles/desktop/package.json`，确认 `dependencies.quickprompt` 是否等于 `link:<本目录>`。
- 两条 profile 断言在判定不成立时打印 `SKIP` 并计数，不再计入失败；汇总行变为 `N PASS / N FAIL / N SKIP`。
- 同时删除「bundles 数量必须为 19」这条断言：宿主会在版本间增删 bundle，与本插件无关，硬编码只会造成误报。

验证：开发工作区 `115 PASS / 0 FAIL`（不跳过）；`release/quickprompt` 副本 `113 PASS / 0 FAIL / 2 SKIP`；两处 `smoke` 均 6 PASS。

## v0.2.32 — 2026-12-06 · 编辑态不再给变量上色（换取光标绝对正确）

用户反馈「光标仍有偏差」，并同意：如果去掉红色变量能解决，就接受这个改动。

**这次不是再调参数，而是删掉那层东西。**

从 v0.2.24 起，模板编辑器是「透明文字的 textarea + 背后一层彩色副本」。为了让光标与红字对齐，先后做过：去掉占位符内边距、钉死 font-weight/letter-spacing/word-spacing/tab-size、修正高度公式（+14 → +18，避免常驻滚动条）、把换行统一归一成 LF、两层同宽滚动条。每一项都真实减少了偏差，但偏差始终残留约半个中文字符——**因为 `<textarea>` 与 `div` 的字形度量本来就不保证逐像素一致**（全角标点、缩放、字重继承都会带来差异）。这是方案的固有上限，不是漏了某个属性。

所以移除该方案：

1. **删除高亮背景层**（`data-qp-role="highlight"`、`.qp-ph-flat`、滚动同步、组词期隐藏逻辑），编辑器只剩 `<textarea>` 一层，文字为 `label-primary`。光标由浏览器画在它所归属的字形上，**位置定义上不可能偏移**。
2. **保留的辅助层只有「隐藏镜像」**：`visibility: hidden`，仅用于测量光标坐标以定位补全下拉，不参与任何绘制。
3. **编辑态的变量反馈改为文字**：模板下方一行「检测到的占位符：…」，并新增「· 缺少同名变量：…」提示（模板里写了占位符但没有对应变量时出现）。这是原先靠颜色传达的信息的替代。
4. **详情页不受影响**：只读 `<pre>` 仍是红字 + 浅底（`.qp-ph`），那里没有光标。

代价（已与用户确认）：**编辑时变量不再是红字**。

验证：
- `build` **24** 条断言。断言语义反转为「编辑器必须是单层」：不得出现 `data-qp-role="highlight"`、不得调用 `qpHightlightTemplate(text)`、不得出现 `color: 'transparent'`，同时仍要求隐藏镜像的度量一致性（`+18` 高度、`fontWeight: normal`、`qpNormalizeNewlines`）与 IME 复检。
- `verify` **115 PASS / 0 FAIL**：新增断言「编辑器内零占位符 span、零高亮层、有且仅有一个不可见镜像」，并确认详情页仍渲染红字。
- 两项敏感性反向验证：把 `color` 改回 `transparent` → build 失败且拒绝写出产物，verify 报「textarea text must be visible」；恢复后全绿。

## v0.2.31 — 2026-12-06 · 彻底解决光标偏移：放弃"透明文字 + 彩色副本"

用户反馈「光标仍恒定偏约半个中文字符」，并建议固定右移半字符。

**不再打补丁，改架构**。前三轮修的都是「让两层的度量保持一致」（去内边距、钉字重、改高度、归一换行），但实测仍偏——说明 `<textarea>` 内部排版与 `div` 无法在所有环境/字体/缩放下保证逐像素一致（中文全角标点尤其明显）。这类偏差可以减小，无法消除。

所以取消「跨层对齐」这个前提：

1. **输入框文字恢复可见**（`color: label-primary`，不再是 `transparent`）。光标由浏览器直接画在真实文字上，**位置定义上就不可能偏**。
2. **变量改为标记块**（`.qp-ph-flat`）：`padding:0`（零宽度）+ `bg-layer-2` 底 + **红色下划线**（`box-shadow: inset 0 -2px 0 state-error-primary`）+ `color: inherit`。因为不再有彩色字形，即使标记块有几像素误差也看不出来。
3. 详情页（静态 `<pre>`）仍是**红字 + 浅底**——那里没有光标，不存在对齐问题。
4. 组词期间仍隐藏背景层，避免标记在候选字下闪动。

代价：编辑时变量不再是红字，而是"浅底 + 红色下划线"。这是为换取**光标绝对正确**所做的取舍。

验证：`smoke` **6 PASS / 0 FAIL**；`build` **24** 条（第 20 条改为要求 `.qp-ph-flat{padding:0;color:inherit` 且**禁止**出现 `color: composing ? ... : 'transparent'`）；`verify` **115 PASS / 0 FAIL**（三处 IME/高亮断言改为「文字始终可见」）。

## v0.2.30 — 2026-12-06 · 光标与红字仍差一个字符？三处字宽根因（用户反馈）

上一版去掉了占位符内边距，但用户仍反馈"光标像向左偏了一个位置"。继续查下去，还有**三处会让两层字宽不等**：

1. **自动高度算少了 4px（最主要）**：`行数 × 20 + 14`，而内容实际需要 `+18`（上下 padding 16 + 上下边框 2）。于是输入框**永远溢出 4px、永远挂着一条 8px 滚动条**；背景层内容不足则不出现滚动条。两层可用宽度差 8px ≈ 一个 12px 字符的宽度——换行点不同，文字与光标就此错开。改为 `+18`，正常情况两层都不出滚动条；真正超行时两层同时出现同样宽度的滚动条。
2. **`<textarea>` 的 UA 字体度量与 `div` 不同**：只设 `font-family/font-size` 时，textarea 仍保留浏览器默认的 `font-weight`、字距等，同样的字符占宽不同。现在把 `font-weight / font-style / font-variant / letter-spacing / word-spacing / text-transform / text-indent / tab-size / direction` 全部显式钉在两层上，消除继承与 UA 默认的差异。
3. **CRLF 索引错位**：`<textarea>` 的 `.value` 只返回 LF，而存储值可能含 CRLF。按 DOM 光标索引去切 CRLF 字符串会**每行偏移 1 个字符**。新增 `qpNormalizeNewlines()`，编辑器渲染背景层、测量镜像、计算插入位置、回传父级全部使用归一后的文本，索引与 DOM 严格一致。

验证：`node tools/smoke.cjs` → **6 PASS / 0 FAIL**（24 断言、115 测试、产物 165362 B）；`verify.cjs` **115 PASS / 0 FAIL**，新增「CRLF 归一」用例（textarea 收到 LF、背景层文本一致、归一后插入光标仍落在 `}}` 之后）；`build.cjs` 第 20 条追加三项静态要求：`lines * line + 18`、`fontWeight: 'normal'`、`qpNormalizeNewlines(props.value)`。

敏感性反向验证：把高度改回 `+14` → build 第 20 条失败并拒绝写出产物；去掉归一（会让 build 断言失败，从源头拦住）。恢复后全绿。

## v0.2.29 — 2026-12-06 · 修复光标与红字错位、多余 `{`（用户反馈）

用户三条反馈其实是**两个根因**：

**根因 A：高亮层改变了字宽（视觉错位的真正来源）**
`.qp-ph` 带 `padding:0 2px`。它作为背景层渲染在透明文字的 textarea 之后，于是每个 `{{变量}}` 比真实文字**宽 4px**，红字整体右移：
- 红色的 `}}` 画在实际位置右侧 → 视觉上「光标停在 `}}` 之前」，实际光标已经在 `}}` 之后；
- 偏差随文本累计 → 「光标像到不了最右边」，其实已经到了。

修复：新增 **`.qp-ph-flat{padding:0}`**，编辑器背景层改用平版（保留红字与浅底，不占额外宽度）；详情页的静态 `<pre>` 仍用带 padding 的版本。另外给两层统一 `overflow:auto` + 同一个 8px 滚动条类，避免出现滚动条时两侧可用宽度不同、换行点不一致导致整体漂移。

**根因 B：只吞掉两个开括号（多余 `{` 的来源）**
`qpAutocompleteContext` 原来只认最后出现的 `{{` 并固定替换 2 个字符。若用户连敲三个 `{`（弹窗没立刻响应时很常见）或混用半/全角 `{｛｛`，插入后就会**残留一个 `{`**。

修复：识别并**吞并整段连续开括号**（半角/全角混合也算），查询词从整段之后计算；`{{{`、`{{{{na`、`{｛｛` 均得到干净的 `{{name}}`；光标停在开括号内部时不触发。

验证：`tools/smoke.cjs` → **6 PASS / 0 FAIL**；`build.cjs` **24** 项（第 20 条新增 `.qp-ph-flat` 存在、两层同款滚动条、背景层传 `flat=true`）；`verify.cjs` **114 PASS / 0 FAIL**（新增「开括号整段吞并」用例：三连/四连/半全角混合、光标在括号内不触发、普通前缀不受影响；背景层 span 必须带 `qp-ph-flat`）。

敏感性反向验证（两项）：删掉 `.qp-ph-flat` 规则 → build 第 20 条失败并拒绝写出产物；禁用吞并逻辑 → verify 该项失败（`1 !== 0`）。恢复后全绿。

## v0.2.28 — 2026-12-06 · 测试体系补齐（冒烟 + 回归）

按"分层测试"重新组织验证，目标是让**体验细节**也能被自动化守住，同时把人眼才能判断的部分固化成清单。

1. **新增 `tools/smoke.cjs`（一键冒烟）**：manifest 可安装性、`cordis.patch.yml` 单行、构建先于产物检查、24 条构建断言、113 项离线测试、Release tarball 存在性，一条命令给结论；任一失败退出码非 0。修了一处自身顺序缺陷（先量产物后构建导致数字滞后）。
2. **光标守卫抽成纯函数 `qpCaretGate(value, expectLen, at)`**：`applyCaret` 改为调用它。这样"计划中的光标恢复不能赢过用户输入"这条规则可以脱离 DOM 单测。
3. **新增 5 项回归测试（113 项）**：
   - `qpCaretGate`：值未变才落位、值已变放弃、无期望值直接应用、负偏移拒绝；
   - `qpVariableMatches`：大小写不敏感、上限 8 条、忽略大小写后同名不再出现「新建」；
   - 自动补全收尾：输入 `}}` 关闭弹窗且不插入、`Tab` 插入、`↑` 从首项绕到末项；
   - 无匹配查询显示「没有匹配的变量」而非静默；
   - 重命名/删除只处理半角 `{{name}}`，**全角 `｛｛name｝｝` 与 CRLF 原样不动**；
   - 跳过已完成的发生：日历与「已完成」同时消失、其余完成记录保留、「未完成」推进到下一天。
4. **新增 `SMOKE_TEST.md`**：分层说明（L1 断言 / L2 逻辑与渲染 / L3 冒烟 / L4 人工），附 6 组人工核对清单（模板高亮、自动补全、光标手感、变量联动、待办日历、主题持久化）与 4 条已知取舍。
5. 体验细节：自动补全项显示长变量名时加省略号，`title` 悬停可见全名。

验证：`node tools/smoke.cjs` → **6 PASS / 0 FAIL**（24 断言、113 测试、产物 162580 B、tarball 1.67 MB）；`node tools/verify.cjs` → **113 PASS / 0 FAIL**。

## v0.2.27 — 2026-12-06 · 修复插入后光标错位 / 光标到不了最右边（用户反馈）

用户反馈两点：「选完变量光标停在 `}}` 之前，偶尔还会莫名多出一个 `{`」；「原始模板里光标永远移不到文本最右边」。

**同一根因**：上一版用 `useEffect([value])` 恢复光标。这个写法有两个缺陷：

1. **effect 跑得太晚**：选择项时鼠标还会补发一次 `click`，浏览器先按点击位置移动光标，effect 再把光标挪走——两者互相打架，光标最终落在 token 内部（`}}` 之前）。之后用户想再输 `{{`，那个 `{` 就插在了 token 里，表现为"莫名多出一个 `{`"。
2. **待恢复位置会残留**：如果这次插入恰好没有改变 `value`（例如内容一致），effect 不会触发，`pendingCaret` 一直留着；**此后每一次值变化都会把光标拽回那个旧位置**，于是"永远到不了最右边"。

修复：

1. **删除该 effect**，改由选择动作自己调度光标：`applyCaret(at, expectLen)` 做**长度校验**，只有当前值长度仍等于插入结果时才设置光标，避免与用户的新输入抢焦点。
2. **两次重试**：`setTimeout(…, 0)` 在 React 提交新值后落位；`setTimeout(…, 60)` 覆盖鼠标随后补发的点击。任一时刻用户已经继续输入（长度变了）即自动放弃。
3. **选择时优先读活的 DOM 选区**（`taRef.current.selectionStart`），而不是可能落后一个事件周期的 `caretRef`——鼠标选择尤其受益。
4. 光标永远落在 `{{name}}` 的 `}}` **之后**；`qpApplyVariableInsert` 的位移计算已有单元测试锁定。

验证：`build.cjs` **24** 项断言全绿，新增第 24 条「insert caret is applied by guarded retries」——要求 `applyCaret` 含 `el.value.length !== expectLen` 校验、两处 `setTimeout(...applyCaret(at, expectLen))` 存在、且**不得存在 `useEffect` 内调用 `setSelectionRange`** 的旧写法；`verify.cjs` **107 PASS / 0 FAIL**（既有插入位移与选择插入用例继续通过）。

敏感性反向验证：把 `applyCaret` 的长度校验删掉 → build 第 24 条失败并拒绝写出产物；恢复后全绿。

> 已知取舍（保留）：非组词状态下选中文本看不到字形，仅见选区底色。

## v0.2.26 — 2026-12-06 · 修复中文输入法下 {{ 永不触发（用户反馈）

用户反馈：「有变量也弹不出来，新建时不出现引导行」。排查后确认根因是**触发判定用错了依据**，与变量多少无关：

1. **输入法路径整条失效**：中文输入法打 `{` / `｛` 时，字符是在 **composition 事件内提交**的，`input` 事件到达时 `composing` 仍为 `true`，旧逻辑直接 `return`；而 `compositionend` 之后又没有重新判断——于是无论有没有变量，列表永远不弹。**这是主因。**
2. **触发改为状态判定**：不再用「本次输入长度差 = 1」这种按键启发式，改为判断「光标是否处在未闭合的 `{{` 之内」（`qpAutocompleteContext`）。打字、删除、移动光标都自然收敛到正确结果。
3. **组词结束即复检**：`onCompositionEnd` 里用提交后的文本与光标调用 `syncTrigger`，IME 用户提交 `{{` 立刻弹出。
4. **组词标记改用 ref**：`compositionstart` 与随后同批到达的 `input` 事件可能在同一批次内处理，`useState` 尚未生效；`composingRef` 同步写入，判定不再有竞态。
5. **粘贴改为显式抑制**：`onPaste` 置 `suppressRef`，跳过该次检测；不再靠长度差猜"是不是粘贴"。
6. **滚动不再关闭弹窗**：自动撑高会在每次按键后改高度、可能触发 `scroll`，旧实现顺手关掉弹窗，等于"刚弹出就消失"。现在滚动只同步高亮层。
7. **无匹配时也有反馈**：查询非空但无命中时显示「没有匹配的变量」，不再静默关闭。

验证：`build.cjs` **23** 项断言全绿（第 23 条改为要求 `compositionend` 复检 `syncTrigger` 与 `onPaste` 抑制，移除已废弃的 `wroteOpener` 判定；第 20 条放宽为兼容 `composingRef` 前缀）；`verify.cjs` **107 PASS / 0 FAIL**，新增 1 项「IME-composed `{{` opens the list after composition ends」——组词中不弹、`compositionend` 后弹出且列出已有变量、真正粘贴带 `{{` 的文本仍不弹。

敏感性反向验证：把 `if (composingRef.current) return;` 改成 `if (false) return;` → 该测试立即失败（"no popup while the IME is still composing"）；恢复后全绿。

> 说明：若更新后仍无反应，多半是 DSH 客户端 bundle 仍是旧缓存（revision 依据 mtime/size）。请**完全退出并重启 DSH**，只刷新面板不够。

## v0.2.25 — 2026-12-06 · 修复输入 {{ 无任何反应（用户反馈）

用户反馈：「在原始模板里输入 `{{` 无法触发新建变量或插入变量」。排查后是**两个原因叠加**，都属于"静默失败"：

1. **空变量列表直接不弹**：新建 Prompt 时变量列表为空，`qpVariableMatches` 返回 0 条，原逻辑「无候选就不弹」导致完全没反应。现改为 **`{{` 必定有反馈**：无变量时显示一行引导「输入变量名后按 Enter 新建，例如 {{topic}}」；一旦输入名字，这一行立刻变成可选的「新建变量」。
2. **一次事件写入两个字符被挡**：原规则只认 `delta === 1`，而粘贴或输入法提交 `{{` 是一次事件写 2 个字符，于是永远不触发。现放行「一次事件恰好写入开括号」的情况（`delta === 2` 且末尾是 `{{` / `｛｛`）；真正的多字符粘贴与删除仍然不弹。
3. **弹窗默认位置兜底**：`pos` 初值从 `{0,0}` 改为 `{34,12}`，即使镜像测量尚未完成（首帧/布局未就绪），弹窗也不会跑到看不见的位置。
4. 引导行不可选：Enter 在引导行上不 `preventDefault`，交还默认换行行为，避免"按了回车却没反应"。

验证：`build.cjs` **23** 项断言全绿（第 23 条追加两项静态要求：`hint: true` 引导行与 `wroteOpener` 放行条件）；`verify.cjs` **106 PASS / 0 FAIL**，新增 1 项「`{{` always reacts, even with zero variables」——空变量下一次性粘贴 `{{` 必弹且含引导文案、继续输入 `{{ti` 出现「新建变量」行、Enter 创建变量并插入 `{{ti}}`、弹窗关闭。

敏感性反向验证（两项）：删掉引导行赋值 → verify 该项失败（"popup must open ... with an empty variable list"）；把 `wroteOpener` 固定为 `false` → build 第 23 条失败并拒绝写出产物。恢复后全绿。

## v0.2.24 — 2026-12-06 · 模板里输入 {{ 弹出变量补全（用户需求）

用户需求：输入 `{{` 自动列出全部变量，键盘/鼠标选择后插入并补全 `}}`；下拉跟随光标；输入不存在的名字直接建变量；半角与全角都识别。

1. **光标跟随的下拉**：`<textarea>` 没有光标坐标 API，用**隐藏镜像层**测量——把 `value.slice(0, caret)` 写进与编辑器同字体/行高/内边距的镜像 div，末尾放 0 宽标记 span，读其 `offsetTop/offsetLeft`，再减去 `scrollTop` 得到相对位置；超出右边界左移、下方空间不足（< 204px）翻到光标行上方。测量在 `useEffect` 内完成，且只有坐标变化才 `setPos`，不会自激循环。
2. **触发规则**（`qpAutocompleteContext`，纯函数）：识别半角 `{{` 与全角 `｛｛`；已闭合（`}}` / `｝｝`）、含换行、含空白、长度 > 60 均不触发；**只认单字符输入**（`delta === 1`），粘贴与输入法组词不弹。
3. **列表与新建**：`qpVariableMatches` 按名称包含匹配（不区分大小写，上限 8 条）；查询非空且无同名变量时追加一条 **「新建变量」**，`Enter` 即创建并插入，**无需确认**（表单里直接加进变量列表；详情页里立即 patch）。
4. **键盘**：`↑ ↓` 移动（循环）、`Enter` / `Tab` 选中（`preventDefault` 防换行/焦点跳走）、`Esc` 只关下拉。鼠标用 `onMouseDown` + `preventDefault`，避免 textarea 失焦丢光标。
5. **Escape 归属**：面板级 Escape 处理器在 window **捕获阶段**先跑，会吃掉按键。新增 `QP_AC` 桥接对象——下拉打开时注册关闭函数，面板处理器优先关闭下拉并 `stopPropagation`，因此一次 `Esc` 不会把整个插件面板关掉。
6. **插入**：`qpApplyVariableInsert` 把「开括号 → 光标」整段替换为半角 `{{name}}`（全角开括号一并规范化），返回新光标位置；`useEffect` 里 `setSelectionRange` 把光标放回 `}}` 之后。
7. **两个编辑器都支持**：新建/编辑页与详情页的「编辑模板」共用 `QpTemplateEditor`（后者同时获得就地高亮）。

验证：`build.cjs` **23** 项断言全绿（新增第 23 条「caret-anchored variable autocomplete」：纯函数存在、方向键与 Enter/Tab 分支、`QP_AC` 桥接与面板侧消费、`onCreateVariable` 接线、全角 `\uFF5B` 识别）；`verify.cjs` **105 PASS / 0 FAIL**，新增 4 项——`qpAutocompleteContext`（半角/全角触发、闭合/换行/空白/超长拒绝）、`qpApplyVariableInsert`（半角化、光标位置、空名 no-op）、`qpVariableMatches`（包含匹配、同名不出现「新建」、空查询只列已有）、以及编辑器交互（单 `{` 不弹、第二个 `{` 弹出并列出全部、继续输入收窄、「新建变量」经 ↓ + Enter 创建并插入、`Esc` 关闭且不改文本）。

敏感性反向验证（两项）：把插入改成空实现 → verify 该测试失败（`'{{co' !== '{{co}}'`）；把面板侧的 `if (QP_AC.close)` 改成 `if (false)` → build 第 23 条失败并拒绝写出产物。恢复后全绿。

## v0.2.23 — 2026-12-06 · 删除变量即时清除模板引用（用户反馈）

用户反馈：「删除某个变量时，模板里还留着 `{{name}}`，希望一起删掉」。

1. **新增 `qpRemoveVariableOccurrences(content, name)`**（`src/core.js`）：删除模板中全部 `{{name}}`，返回 `{ content, count }`。与改名同一套精确 token 语义——只匹配 `{{name}}`（含两侧大括号），**删除 `a` 不会碰 `{{ab}}`**；换行与其余空格原样保留，不做"美化"式重排；空名字 / 无出现为 no-op。
2. **表单**：`PromptForm` 新增 `removeVariable(i)`，删除变量时同步清理模板，并提示「已从模板中删除 N 处 {{name}}」。删除按钮 tooltip 改为「删除变量（同时移除模板中的引用）」。
3. **详情页**：`PromptDetail` 的变量删除同样在同一个 `patch()` 里同时更新 `variables` 与 `content`，避免"详情页删了变量、模板还指着旧名"的不一致。
4. **提示文案**：变量区常驻说明更新为「改变量名或删除变量会自动同步更新模板中对应的 {{变量名}}」。
5. **可撤销性**：表单内的删除只改表单状态，不落盘；点「取消」即可放弃，未保存前不会污染已有 Prompt。详情页因是即时保存，提示语会明确告诉删了几处。

验证：`build.cjs` **22** 项断言全绿（新增第 22 条「variable delete syncs template placeholders」：要求纯函数存在，且表单与详情页两处都真的调用它）；`verify.cjs` **101 PASS / 0 FAIL**，新增 3 项——
- `qpRemoveVariableOccurrences`：多处删除计数、`{{xy}}` 不被误伤、空名字/无出现 no-op、换行与空格原样保留；
- `PromptForm` 删除同步：`A {{a}} B {{ab}} C {{a}}` 删掉变量 `a` 后模板变 `A  B {{ab}} C `，只剩变量 `ab`，并出现「已从模板中删除 2 处 {{a}}」；
- `PromptDetail` 删除同步：点击删除后落盘内容为 `x  y {{ab}}`，变量列表只剩 `ab`。

敏感性反向验证（两项）：把表单里的调用替换成空实现后，build 第 22 条失败且拒绝写出产物；verify 的表单测试失败（模板仍是 `A {{a}} B {{ab}} C {{a}}`）。恢复后全绿。

## v0.2.22 — 2026-12-06 · 改变量名即时同步模板占位符（用户反馈）

用户反馈：「改变量名称后如果模板里还是旧名字，很容易忘记改；希望改名时自动同步」。

1. **新增 `qpRenameVariableOccurrences(content, oldName, newName)`**（`src/core.js`）：把模板中的 `{{旧名}}` 精确替换为 `{{新名}}`，返回 `{ content, count }`。
   - **必须精确到整 token**：只替换 `{{旧名}}`（含两侧大括号）。用普通子串替换会把 `{{ab}}` 里的 `a` 也换掉，产生 `{{bb}}` 这类损坏——有专门测试锁定；
   - 空名字 / 同名 / 无出现均为 no-op（`count: 0`），不清空模板、不写入 `{{}}`；
   - 换行与前后空格原样保留（逐段拼接，不走正则）。
2. **表单内即时同步**：`PromptForm.patchVar()` 在收到 `name` 修改时调用该函数——每敲一个字符就把模板中的旧名替换成当前名，所以逐字输入同样安全（a → ab → abc 会连续跟随，且不会误伤本来就存在的 `{{ab}}`）。
3. **操作可见**：同步发生时显示提示「已同步模板中 N 处 {{旧}} → {{新}}」；变量区标题下新增常驻说明「改变量名会自动同步更新模板中对应的 {{变量名}}」，让行为可预期。
4. **边界**：把名字清空时不改写模板（此时字段处于编辑中，提交时由既有的「变量名不能为空」校验拦下）。

验证：`build.cjs` **21** 项断言全绿（新增第 21 条「variable rename syncs template placeholders」：要求纯函数存在且 `patchVar` 真的调用它）；`verify.cjs` **98 PASS / 0 FAIL**，新增 2 项——
- `qpRenameVariableOccurrences`：多处替换计数、`{{ab}}` 不被误伤（`{{ab}} {{a}}` → `{{ab}} {{name}}`，count 1）、空目标/同名/无出现为 no-op、换行与空格原样保留；
- `PromptForm` 改名同步：模板 `你好 {{a}}，还有 {{ab}} 和 {{a}}`，把变量 `a` 改成 `ab` 后模板变为 `你好 {{ab}}，还有 {{ab}} 和 {{ab}}`，并出现「已同步模板中 2 处」提示；把名字清空后模板保持不变。

敏感性反向验证（两项）：把 `patchVar` 里的调用替换成空实现后，build 第 21 条立即失败且拒绝写出产物；verify 的表单测试也失败（模板仍是旧名）。恢复后全绿。

## v0.2.21 — 2026-12-06 · 变量直接在模板输入框内标红（替代预览块）

用户反馈：「不要在下方的实时预览里才看到红字，我要直接在原始模板里看到红色变量名」。

**实现**：`<textarea>` 本身只能整块一色，所以改成**叠加层编辑器** `QpTemplateEditor`：
- **底层**：一个 `position:absolute` 的镜像层，用 `qpHightlightTemplate()` 渲染同一段文本，`{{变量}}` 是红色 `.qp-ph`，负责画背景与边框；
- **上层**：真实的 `<textarea>`，文字 `color: transparent`、`caret-color` 保持正常色（光标可见），背景透明，字号 / 行高 / 内边距 / 边框与底层层层对齐；
- 滚动同步：`onScroll` 把 `scrollTop/scrollLeft` 抄给底层，超过 12 行滚动时高亮不跑位。

**中文输入法安全**：组词（composition）期间自动把 textarea 文字切回正常颜色、并隐藏底层镜像，避免候选字透明到看不见；`compositionend` 后恢复透明文字与高亮。这是这个技巧在中文场景能用的前提。

1. 移除上一版新增的「实时预览」块（`实时预览` 文案与容器全部删除），模板区高度恢复正常。
2. 「检测到的占位符：…」保留，并在有变量时追加「（模板中已实时标红）」。
3. 新增 `QpTemplateEditor` 组件与 `qpTemplateEditor()` 工厂（签名与 `qpTextarea` 一致）；hooks 仍封装在组件内部，调用方 hook 顺序不变。
4. `QpTemplateEditor` 加入 `__test__` 导出，供离线验证直接渲染。

验证：`build.cjs` **20** 项断言全绿（新增第 20 条「template editor highlights in place and survives IME」：要求镜像层调用 `qpHightlightTemplate(props.value)`、存在 composition 处理与 `visibility: composing ? 'hidden' : 'visible'`、表单确实使用 `qpTemplateEditor(content,`、且不再残留「实时预览」）；`verify.cjs` **96 PASS / 0 FAIL**，新增/改写 1 项——断言模板编辑器首帧即产出两个 `.qp-ph`、textarea 文字透明且 `caretColor` 正常、镜像层可见；模拟 `compositionstart` 后文字不透明且镜像层 `hidden`，`compositionend` 后恢复；并断言 `PromptForm` 的模板字段确实使用该编辑器。

敏感性反向验证（两项都做）：把 textarea 颜色改成恒不透明 → verify 该项立即失败（`textarea glyphs must be transparent`）；把镜像层 `visibility` 的条件去掉 → build 第 20 条失败并拒绝写出 `lib/client.js`。恢复后全绿。

## v0.2.20 — 2026-12-06 · 新建 Prompt 时变量实时标红（用户反馈）

用户反馈：「新建 Prompt 时，变量要等保存后才变红；希望输入时就能看到红色变量」。

**为什么不是"直接给 textarea 上色"**：`<textarea>` 只能整体一个颜色，无法给子串着色。业界常见的做法是「文字设透明 + 背后一层高亮副本」，但这会让**中文输入法的候选字也变成透明**——打字时看不见自己正在输入的字，不可接受。因此采用「编辑器保持原样 + 下方实时预览」的结构。

1. **模板框下方新增「实时预览」块**：每次按键都用与详情页完全相同的 `qpHightlightTemplate()` 渲染，`{{变量}}` 立即以 `state-error-primary`（红字 + 浅底 `.qp-ph`）显示，不需要保存。
   - 预览标题右侧实时显示已识别变量数量（如「变量已标红 · 共 2 个」），无变量时提示「输入 {{变量名}} 后会立即标红」；
   - 预览区 `max-height: 160px` 内滚动，长模板不撑爆表单；
   - 空内容显示「还没有内容。」，不渲染空 `<pre>`。
2. **保留「检测到的占位符」清单**，与预览互为补充：预览看"哪里标红"，清单看"识别到了哪些名字"。
3. **零新增状态**：预览是 `content` 的纯派生，不引入额外 `useState`，hook 顺序不变（白屏红线不受影响）。

验证：`build.cjs` **19** 项断言全绿；`verify.cjs` **96 PASS / 0 FAIL**，新增 1 项「live preview highlights {{variables}} before saving」——编辑态渲染即断言两个 `{{…}}` 都产出了 `.qp-ph` 红色 span，并对模板框触发一次 onChange 后确认预览跟着**未保存**的新文本变化（只剩新占位符）。该项做过敏感性反向验证：把预览改回纯文本后测试立即失败（`[]` 无高亮 span），恢复后全绿。

## v0.2.19 — 2026-12-06 · 修复变量名输入框逐字失焦（用户反馈）

用户反馈：「新建 Prompt 时修改变量名称，每输入一个字母，输入框就失去焦点，只能一个字母一个字母地点回来输入」。

**根因**：变量行的 React `key` 用了 `v.name + '-' + i`。React 用 key 判断"这是不是同一行"；改名字时每敲一个字符 key 就变了，React 认为旧行消失、新行出现，于是**卸载并重建整行 DOM**，正在聚焦的 `<input>` 随之销毁——焦点丢失、光标归零。

1. **变量行 key 改为按位置**：`key: 'var-' + i`（`PromptForm` 与 `PromptDetail` 两处）。编辑期间行位置不变，key 恒定，React 只更新 props，DOM 与焦点保持。输入框是受控组件（`value` 来自 state），位置 key 不会出现"删一行后显示错值"。
2. **构建期静态守卫**：`build.cjs` 新增第 19 条断言「variable rows keyed by position, not by name」——扫描所有 `key:` 表达式，禁止 `v.name` 形式，并要求存在至少 2 处 `key: 'var-' + i`。
3. **回归测试**：`verify.cjs` 新增「编辑变量名时行保持挂载」——渲染编辑态 PromptForm，取变量名输入框触发一次 onChange，再渲染，断言行 key 前后一致（`['var-0']`）、受控值正确显示；同时对 `PromptDetail` 做同样断言。

验证：`build.cjs` **19** 项断言全绿；`verify.cjs` **95 PASS / 0 FAIL**。两条守卫均做过**敏感性反向验证**：把 `key: v.name + '-' + i` 注回源码后，verify 该项立刻 FAIL（"variable row must be keyed by position"），build 第 19 条也 FAIL 且拒绝写出 `lib/client.js`；恢复后全绿。

## v0.2.18 — 2026-12-06 · 循环待办删除改三选弹窗（用户反馈）

用户反馈：「日历中删除某一天的循环事件，会自动把全部循环日期的待办都删除」。

1. **删除循环发生时弹三选对话框**（日历右侧当日明细 / 未完成视图的行删除按钮）：
   - **仅删除当前日期**（primary）：只删该次发生，循环规则继续生成其他日期——通过 `exceptions.skipped` 实现；
   - **删除全部循环日期**（danger）：软删除整个系列（同旧版行为），循环规则停止生成；
   - **取消**：关闭弹窗，不做任何操作。
   - 弹窗显示待办名称、循环规则摘要（`qpRuleSummary`）与操作日期（含星期）。
2. **非循环待办不受影响**：日历/未完成行删除与「全部」视图的系列删除仍走原两按钮确认（删除系列 + 取消），因为一次性待办没有"仅删一天"的语义。
3. **新增 `qpSkipOccurrence(series, date)`**（`src/core.js`）：为该日期写 `skipped` exception；同时清掉同日期的 completion 记录，避免已完成的某次在「已完成」里残留幽灵行。幂等：重复 skip 同一日期为 no-op。`qpExpandOccurrences` 原本就会跳过 `skipped` 的 exception，无需改动。
4. **`qpConfirm` 支持 `actions` 数组**（`src/ui-widgets.js`）：`{label, onClick, primary, danger, quiet}` 列表渲染多按钮，每个按钮执行后自动关闭弹窗；旧的 `{confirmText, onConfirm}` 两按钮形态完全不变（回归测试锁定）。
5. **行删除按钮带日期**：`occurrenceRow` 的 `onDelete` 回调从 `(seriesId)` 改为 `(seriesId, date, title)`，`MainPanel.askDeleteTask` 据此判断走三选还是旧两按钮分支。
6. `__test__` 导出面新增 `qpConfirm`，供离线验证直接渲染弹窗。

验证：`build.cjs` **18** 项断言全绿；`verify.cjs` **94 PASS / 0 FAIL**，新增 2 项——`qpSkipOccurrence`（只删一日期/规则继续生成/幂等/同日 completion 一并清除/非法日期拒绝）与三选弹窗渲染（三个按钮文案与顺序、点「仅删除当前日期」触发对应动作并自动关闭、旧两按钮形态回归不变）。

## v0.2.17 — 2026-12-05 · 选中态改浅灰（写入规范）+ 新增「未完成」视图（用户反馈）

1. **日历选中日改为浅灰**：原来用品牌蓝填充（`button-primary-fill`）+ 反白文字，与 Prompt 列表的选中行不一致。现统一为 **`--dsw-alias-interactive-bg-active`（中性浅灰）+ 正常文字色**，与 `PromptsView` 选中行、命令面板当前项同一 token；「今天」仍用品牌色数字圆描边，两者可同时成立。品牌色只保留给主按钮与焦点环。
2. **新增「未完成」视图**：页签变为 **日历 / 未完成 / 全部 / 已完成**。语义是**每个待办系列只列最早一条未完成发生**（一行一系列），避免每日循环任务把列表刷成 30 行；回看 60 天让逾期项浮现、前看 366 天保证总能取到下一条。
   - 行显示 `MM-DD HH:mm`，逾期行整段用错误色并加「逾期」徽标；
   - 按提醒日期升序、同日按时间；
   - 行内勾选即完成该次，下一条未完成自动补位；
   - 已完成的一次性待办不再出现在列表里。
3. **新增 `qpPendingOccurrences(tasks, today)`**（`src/core.js`），把「未完成」的定义放在可测试的纯函数里；视图只负责渲染。
4. **DESIGN_SYSTEM.md v1.3**：
   - 新增 **§3.1 选中态（Selection）——全插件统一**：选中 = 浅灰底 + 正常文字色，不反白、不用品牌色填充；含 hover / 焦点环的正交关系与反例，**新增任何可选中列表都必须复用**。
   - 新增 **§10.2 未完成视图规范**（语义、行规格、逾期徽标、排序、空态、为什么不按发生全列）。
   - §10.1 状态表按新选中色重写（选中 + hover 不再叠加）。

验证：`build.cjs` **18** 项断言全绿；`verify.cjs` **92 PASS / 0 FAIL**，新增 2 项——`qpPendingOccurrences` 的「一行一系列 / 逾期优先 / 完成后推进 / 已删除排除」，以及 TasksView 未完成视图「已完成系列被过滤、恰好一条逾期徽标、两行日期都显示」；另在日历断言里锁死"选中格背景必须是 `interactive-bg-active` 且文字不反白"。

## v0.2.16 — 2026-12-05 · 不循环待办显示具体提醒日期（用户反馈）

用户反馈：「全部 / 已完成 里，不循环的待办要显示具体的提醒日期」。

问题不在数据而在措辞：**全部**视图原来对不循环待办写的是「起始 2026-12-05」——「起始」读起来像循环规则的起点，看不出这就是提醒日；**已完成**视图虽然有日期，但没有标明它是提醒日。

1. **全部视图**：不循环 → **`提醒 2026-12-05 周六`**（含星期，便于判断哪天到期）；循环任务仍显示 `起始 … · 下次 …`。
2. **已完成视图**：副标题改为 **`提醒 2026-12-05 周六 · 完成于 20:56`**。
3. **新增 `qpWeekdayLabel(ymd)`**（`src/core.js`）：统一「周X」措辞，日历右侧明细的日期头也改用它，三处不再各写一份 `['日','一',…]`。非法日期返回空串，可直接拼接。

验证：`build.cjs` **18** 项断言全绿；`verify.cjs` **90 PASS / 0 FAIL**，新增 2 项——`qpWeekdayLabel` 与日历列布局逐一对应（42 格每格星期必须等于 `表头[i % 7]`）、以及 TasksView 全部视图对不循环待办必须出现「提醒 + 日期 + 星期」且不得再出现「起始」。

## v0.2.15 — 2026-12-05 · 日历重做：日期居中放大 + 左月历右明细（用户反馈）

用户反馈「日历有点粗糙」「建议把今天和日历合并」。

1. **日期数字居中放大**：原来数字左对齐、与居中的星期表头错开一列宽，看着是歪的。现在数字包在 **26×26 圆形**内、单元格 `align-items: center`，数字轴与表头轴严格重合；字号 **11px → 13px**，字重 500（今天/选中 700）。单元格 `min-height 52 → 46`、`gap 4 → 2`、圆点 `6px → 5px` 且居中排列。
2. **「今天」并入「日历」**：tab 从 **今天 / 日历 / 全部 / 已完成** 收敛为 **日历 / 全部 / 已完成**。日历改为 **左右分栏**：左侧月历（`flex 1 1 56%`，右侧 `0.5px` 分隔线），右侧当日明细（`flex 1 1 44%`，自带滚动区与固定头部）。
3. **窄态（< 768px）自动堆叠**：改为上下布局——月历在上（`flex 0 0 auto`）、明细在下（`flex 1 1 auto`，`border-top` 分隔），月历仍是完整 42 格。
4. **明细头部信息更全**：`12 月 5 日 · 周六` + 「今天」徽标 + 「N 项」+ 右侧「+ 新建」；新建时以选中日为默认提醒日期。
5. **日期迁移**：旧 `prefs.taskView === 'today'` 自动落到 `calendar`，不会打开空白页签。
6. **代码清理**：`occurrenceRow()` 去掉已无调用者的 `showDate` 参数；`todayRows` 计算删除（合并后由 `qpOccurrencesByDay` 提供）；外层容器在日历 tab 下 `overflow: hidden`，避免双滚动条。
7. **DESIGN_SYSTEM.md v1.2**：§10.1 按新结构重写（分栏比例、46px 单元格、26px 数字圆、状态表增加「选中且是今天」、7 条行为约束），并说明「数字为什么必须装在圆里」。

验证：`build.cjs` **18** 项断言全绿；`verify.cjs` **88 PASS / 0 FAIL**，日历组件断言扩展为——42 格 + 唯一选中日 + **页签恰为「日历/全部/已完成」**（无重复的「今天」）+ 右侧显示「M 月 D 日 · 周X」+ 宽态存在左右分栏 / 窄态改为堆叠且仍有 42 格。

## v0.2.14 — 2026-12-05 · 置顶图钉图标 + 待办日历视图（用户反馈）

1. **置顶改为图钉图标**：`◉ / ○` 会被读成单选按钮，换成 Fluent 2 风格的图钉（钉帽 + 钉针 SVG）：未置顶为 `currentColor` 描边、已置顶为 `state-business-primary` 实心填充。同时移除标题前的 `[置顶]` 文本前缀——状态已由图标颜色表达。
2. **待办新增「日历」视图**：Fluent 2 MonthPicker 模型，**周一起始、固定 6×7 = 42 格**，跨月日期降透明保留（切月不跳动高度）。每格显示日期 + 最多 4 个颜色圆点（颜色 = 待办语义色，已完成半透明）+ `+N`；点某天在下方展开当天明细（勾选完成 / 重开 / 编辑 / 删除，行规范与「今天」完全一致）。顶部 `‹` `›` 换月、「今天」回到当月并选中今日、右侧显示「本月 N 项」。
3. **抽纯函数** `qpCalendarCells()` / `qpOccurrencesByDay()`：周偏移 `(getDay()+6)%7` 是最易出错的一步，改为可单元测试的纯函数，视图不再手写日期数学。
4. **惰性求值**：仅 `view === 'calendar'` 时才展开 42 天发生，其它 tab 不承担这份计算。
5. **抽出行渲染器** `occurrenceRow()`：今天 / 日历共用一个行组件，避免两套视觉语言漂移；顺带把「全部」视图的「编辑任务 / 删除任务」统一为「编辑待办 / 删除待办」。
6. **DESIGN_SYSTEM.md v1.1**：新增 §9.1（状态类图标必须用实物隐喻，附置顶规范与反例）与 §10.1（日历视图完整规格：网格、单元格状态表、圆点密度、当日列表、行为约束、技术选型说明）。

> 技术选型：**未引入 `@fluentui/react-components`**。本插件是 linked bundle（单文件 `lib/client.js`、零 npm 依赖、无打包器），无法加载 React 组件库；因此按 Fluent 2 的日历设计规范与宿主令牌手工实现同等交互与尺寸。

验证：`build.cjs` **18** 项断言全绿（新增「日历复用已测试的网格函数」「置顶为图钉而非单选字形」）；`verify.cjs` **88 PASS / 0 FAIL**（新增 3 项：42 格周一起始与连续性、按日分桶排序、TasksView 日历真渲染 42 格且唯一选中日）。

## v0.2.13 — 2026-12-05 · 新建 Prompt 表单精简 + 分类弹窗（用户反馈）

1. **删除表单变量卡标题**：「请修改变量内容（类型固定为 text，值支持长文本）」移除（详情页的静态标题保留）。
2. **「+ 新建分类」改为弹窗**：PromptForm 内不再用内联单行输入，改为居中弹窗（遮罩 + `elevation-prominent`），内含**多行文本域，每行一个名称**，与「分类」tab 的批量创建效果一致；实时显示「将创建 N 个分类」，创建后自动选中第一个新分类，并关闭弹窗。
3. PromptForm 根节点改为 `position:relative` 容器 + 内部滚动区，弹窗以 `absolute inset:0` 覆盖面板；弹窗内的错误提示与表单底部去重。

### 验证
- 新增构建断言「no variable-card heading inside the form」（该文案全产物仅允许出现 1 次 = 详情页）。
- `node tools/build.cjs` **16 条**断言全绿；`node tools/verify.cjs` **85 PASS / 0 FAIL**；`lib/client.js` 124533 B / 2598 行。

### 未验证（红线不变）
- 真实 DSH 窗口中的弹窗遮罩与多行输入未实测；重启 / `Ctrl+R` 后复验。

## v0.2.12 — 2026-12-05 · 分类批量创建（用户反馈）

1. **分类页页头按钮改名并支持批量**：`+ 新建 Prompt` → **`+ 新建分类`**（仅分类页），点击打开 `CategoryForm`：多行文本域，**每行一个名称**，一次创建多个分类。
2. **移除分类管理页内旧的单行输入**：删掉「输入新分类名称」输入框与「新建分类」按钮（入口统一到页头）。
3. 新增纯函数 `qpCreateCategories(state, text)`：按行切分（兼容 `\r\n`）、忽略空行与首尾空格、重名跳过并汇总；订单号按当前最大值递增。返回 `{created, skipped}`。
4. 表单反馈：实时显示「将创建 N 个分类」；创建后提示「已创建 N 个分类；跳过 M 个（原因）」，全部失败时给出具体原因。

### 验证
- 新增 2 项批量创建回归（多行/空行/重名/顺序 + 全空输入），`node tools/verify.cjs` **85 PASS / 0 FAIL**。
- `node tools/build.cjs` 15 条断言全绿；`lib/client.js` 122206 B / 2563 行。

### 未验证（红线不变）
- 真实 DSH 窗口中的多行输入与批量创建未实测；重启 / `Ctrl+R` 后复验。

## v0.2.11 — 2026-12-05 · 待办页文案与重复按钮（用户反馈）

1. `新建任务` → **`新建待办`**（页头按钮、空状态 CTA、表单标题、创建提示全部统一）。
2. **去掉重复的「新建」按钮**：待办工具栏里的「+ 新建任务」删除，只保留主面板页头的那一个（与 Prompt 视图一致）；空状态引导按钮仍保留（属提示区，非重复入口）。
3. 表单标签：`事项名称` → **`待办名称`**（校验提示同步）；`日期` → **`提醒日期`**；`时间` → **`提醒时间`**。
4. 表单标题：`编辑任务` → `编辑待办`。

### 验证
- `node tools/build.cjs` 15 条断言全绿；`node tools/verify.cjs` **83 PASS / 0 FAIL**；`lib/client.js` 118884 B / 2501 行。

### 未验证（红线不变）
- 真实 DSH 窗口布局未实测；重启 / `Ctrl+R` 后复验。

## v0.2.10 — 2026-12-05 · 今天视图补删除按钮（用户反馈）

1. 「待办 → 今天」每个事项行右侧新增**删除按钮（✕）**，与「全部」视图一致：调用 `props.onDelete(seriesId)` 弹出「删除任务系列」确认，删除整个系列（含完成历史），循环规则停止生成。
2. 仅删单次发生仍走「已完成」里的重开 / 批量删除，语义不变。

### 验证
- `node tools/build.cjs` 15 条断言全绿；`node tools/verify.cjs` **83 PASS / 0 FAIL**；`lib/client.js` 118932 B / 2502 行。

### 未验证（红线不变）
- 真实 DSH 窗口中的按钮布局与确认流程未实测；重启 / `Ctrl+R` 后复验。

## v0.2.9 — 2026-12-05 · 变量区简化 + 复制语义（用户反馈）

1. **去掉「不需要变量 / 需要变量」开关**：新建 / 编辑 Prompt 时变量卡始终显示，直接点「添加变量」即可增行；提交时按实际变量数组保存，不再有 needsVars 状态。
2. **列表行副标题不再显示变量数量**：只保留「分类 · 更新时间」。
3. **按钮改名**：`复制渲染结果` → **`复制变量内容`**（toast 同步改为「已复制变量内容」）。
4. **复制使用创建时填写的值**：
   - 提交时把变量当前值持久化为 `defaultValue`（已有 defaultValue 不覆盖）。
   - `复制变量内容`（`qpRenderTemplate`）：当前值优先，为空回退 `defaultValue`，两者皆空则保留 `{{name}}` 占位符（**修复了 v0.2.0 起空值会渲染成空白的历史缺陷**）。
   - `复制原始模板`（新增 `qpRenderWithDefaults`）：只用持久化默认值替换，未设默认值的占位符保留原样，不泄漏临时输入。
5. `tools/verify.cjs`：移除已不存在的「需要变量」点击（2 处），改为直接断言「添加变量」按钮存在；新增 2 项默认值渲染断言。hook 数下限由 10 调为 9（少了一个 useState）。

### 验证
- `node tools/build.cjs` 15 条断言全绿；`node tools/verify.cjs` **83 PASS / 0 FAIL**；`lib/client.js` 118804 B / 2501 行。

### 未验证（红线不变）
- 真实 DSH 窗口中的变量区交互与复制结果未实测；重启 / `Ctrl+R` 后复验。

## v0.2.8 — 2026-12-05 · 全量中文化 + 变量卡静态标题（用户反馈）

1. **详情页变量卡标题改为静态中文**：`VARIABLES · N · TEXT ONLY` → **「请修改变量内容」**（不随 Prompt 变化）；表单页同步改为「请修改变量内容（类型固定为 text，值支持长文本）」。
2. **全量中文化**（保留专用名词 `Prompt` / `JSON` / `DSH` / `Host` / `text`，数据字段名不变）：
   - 按钮：`Add variable` → 添加变量；`Copy rendered` → 复制渲染结果；`Copy original` → 复制原始模板
   - 字段标签：`CATEGORY · 分类` → 分类；`VARIABLES · 变量` → 变量；`TITLE · 标题` → 标题；`ORIGINAL TEMPLATE · 原始模板` → 原始模板；`REPEAT · 循环规则` → 循环规则
   - 列表：`Favorites` / `Pinned` → 收藏 / 置顶；`Repeating` → 仅循环
   - 分页：`1–20 of 128` → `第 1–20 条 · 共 128 条`；`20 / page` → `每页 20 条`
   - 命令面板分组：`PROMPTS` / `TASKS` / `CATEGORIES` → Prompt / 待办 / 分类；搜索占位「搜索 Prompt / 待办 / 分类…」
   - 备份页：`schemaVersion` → 数据版本；`exact Fetch route` → 下载接口；导入结果 `merge/overwrite` → 合并/覆盖
   - 版本徽标同步为 `v0.2.8`
3. `tools/verify.cjs` 中按文案定位按钮的 4 处 `Add variable` 同步改为「添加变量」，避免测试失效。

### 验证
- `node tools/build.cjs` 15 条断言全绿；`node tools/verify.cjs` **81 PASS / 0 FAIL**；`lib/client.js` 117139 B / 2458 行。

### 未验证（红线不变）
- 真实 DSH 窗口中的中文排版与按钮宽度未实测；重启 / `Ctrl+R` 后复验。

## v0.2.7 — 2026-12-05 · 文案/布局修正 + 修复「自动跳回 DSH 会话」（用户反馈）

1. **搜索占位语**改为「搜索标题 / 内容…」：产品无标签功能，去掉误导性「标签」。
2. **Tab 名称** `Tasks` → **待办**。
3. **分页每页条数下拉**宽度 92 → 116px：`20 / page` 不再被截断。
4. **修复「有时自动跳出到 DSH 最新会话」**：
   - 根因：`MainPanel` 在 `window` 上挂 `keydown`（冒泡阶段）处理 `Escape` 时未消费事件，原生 Esc 继续冒泡到 DSH 的全局处理，被其当作「关闭插件面板」并切回上一次会话。
   - 修复：改为**捕获阶段**监听（`addEventListener(..., true)`），在面板内 / 命令面板打开时对 `Escape` 与 `Mod+Shift+Comma` 执行 `preventDefault() + stopPropagation()`；原生 select / date / time 控件的 Esc（用于关闭自身弹层）保持默认行为。命令面板内部 `onKey` 同步补 `preventDefault`。
   - 新增构建断言「global keydown is capture-phase and consumes Escape」防回归。

### 顺带核验（未改动）
- `~/.dsh/profiles/desktop/cordis.patch.yml` 在 2026-12-05 22:33 被 **DSH 自己重写**（GBK → UTF-8，10173 → 9745 B，`insert:` 计数 0，无 quickprompt 字样）。这不是本插件所写；`verify.cjs` §9 的判据已从「与旧备份字节相同」改为更本质的不变量：**文件可解码 + 无 quickprompt + 无 insert 条目**，避免宿主正常重写导致误报。

### 验证
- `node tools/build.cjs` **15 条**断言全绿；`node tools/verify.cjs` **81 PASS / 0 FAIL**；`lib/client.js` 117186 B / 2458 行。

### 未验证（红线不变）
- 真实 DSH 窗口中 Esc 行为与列表布局未实测；重启 / `Ctrl+R` 后复验。

## v0.2.6 — 2026-12-05 · Prompt 列表「整条复制」（用户反馈）

1. **列表行的 𐄂 按钮由「复制原始模板文本」改为「整条复制 Prompt」**：原实现仅把模板文本写入剪贴板（在部分 renderer 下无可见反馈），与用户预期不符。
2. 新增纯函数 `qpDuplicatePrompt(state, sourceId)`：为副本生成新 id，深拷贝 content / description / variables / tags / favorite / pinned / categoryId，重置 createdAt / updatedAt，标题自动追加 `- 1` / `- 2` / `- 3` …（跳过已删除的兄弟，保证唯一），副本插入列表首位。
3. 点击后 toast 提示「已复制为「原标题 - 1」」；详情页的 `Copy original`（复制模板文本到剪贴板）保持不变，两者语义区分。

### 验证
- 新增 2 项纯函数回归测试（新 id + 深拷贝独立性 + 后缀递增 + 源缺失报错），`node tools/verify.cjs` **81 PASS / 0 FAIL**。
- `node tools/build.cjs` 14 条断言全绿；`lib/client.js` 115688 B / 2432 行。

### 未验证（红线不变）
- 真实 DSH 窗口中点击复制与列表刷新未实测；重启 / `Ctrl+R` 后复验。

## v0.2.5 — 2026-12-05 · 任务列表信息增强 + 日期控件（用户反馈）

1. **Task 列表行右侧显示到期日期时间 + 循环模式**：「今天」视图每行右侧显示 `MM-DD HH:mm` 与循环模式徽标（如「每周一、周三」，Accent 色小标签）；「全部」视图每行右侧显示完整循环摘要 + 到期时间。原行的 `↻` 符号由文字徽标替代，信息更明确。
2. **新建 / 编辑任务日期选择改用原生日期控件**（`type="date"`）：开始日期与循环结束日期均支持点击日历图标快速选择；时间保持 `type="time"`。
3. **修复时间控件错位**：根因是 `.qp-input` 的 `line-height:1.6` 作用于原生 date/time 控件导致值下坠、选择器图标被裁切；为 `[type=date/time/datetime-local]` 增加专用规则（`line-height:normal` + 内边距 + `tabular-nums`），并统一日历/时钟图标样式与 hover 反馈。

### 验证
- `node tools/build.cjs` 14 条断言全绿；`node tools/verify.cjs` **79 PASS / 0 FAIL**；`lib/client.js` 114353 B / 2397 行。

### 未验证（红线不变）
- 真实 DSH 窗口中原生日期控件与列表布局未实测；重启 / `Ctrl+R` 后复验。

## v0.2.4 — 2026-12-05 · 详情页布局简化（用户反馈）

1. **复制按钮移至详情页顶部**：`Copy rendered`（Accent 主按钮色）与 `Copy original`（Outline 描边款）并排放在标题右侧，按 Fluent 2 变体颜色区分（DESIGN_SYSTEM.md §6）；功能与 toast 反馈不变。
2. **详情页顶部不再显示「分类」选择器与「更新时间」**：分类修改仍可在编辑表单中完成。
3. **详情页不再显示「RENDERED PREVIEW」区块**：渲染结果通过顶部 `Copy rendered` 一键获取；Original Template 编辑 / 预览保留。

### 验证
- `node tools/build.cjs` 14 条断言全绿；`node tools/verify.cjs` **79 PASS / 0 FAIL**；`lib/client.js` 112803 B / 2374 行。

### 未验证（红线不变）
- 真实 DSH 窗口中以上交互未实测；重启 / `Ctrl+R` 后复验。

## v0.2.3 — 2026-12-05 · 表单简化 + 变量行交互优化（用户反馈）

1. **新建 / 编辑 Prompt 表单去掉「DESCRIPTION · 描述」输入区**：数据模型 `description` 字段保留（旧数据不丢，详情与搜索兼容），仅不再提供表单入口。
2. **变量值输入框默认改单行**（表单与详情一致）；变量数据模型仍是 `text` 长文本（渲染与存储不变），只是编辑框改为单行。
3. **变量行的 `type: text` 徽标换成复制图标（⎘）**：点击复制 `{{变量名}}`（含双花括号）到剪贴板；表单内用行内绿色提示「已复制 {{name}}」，详情页复用 toast。表单与详情两处同步替换。

### 验证
- `node tools/verify.cjs` **79 PASS / 0 FAIL**：敏感性反向验证的 patch 目标从 `qpTextarea` 迁移到 `qpInput`（变量行现在经它渲染，回归语义不变：含 hooks 的工厂在循环内被直接调用仍会触发 hook 增长）。
- `node tools/build.cjs` 14 条断言全绿；`lib/client.js` 113703 B / 2386 行。

### 未验证（红线不变）
- 真实 DSH 窗口中以上交互未实测；重启 / `Ctrl+R` 后复验。

## v0.2.2 — 2026-12-05 · Fluent 2 视觉语言落地 + 设计规范文档

### 变更
1. **UI 整体改为 Fluent 2 设计语言**（`https://fluent2.microsoft.design/`）：
   - 控件统一尺寸档位：按钮 / 输入 / 下拉 32px（small 28px / large 40px），4px 间距网格。
   - 圆角收敛到官方四档 `--dsw-radius-xs/sm/md`（4 / 8 / 12px），去掉 7 / 10 / 11 等档外值。
   - 按钮新增变体：Primary（`button-primary-fill`）、Outline（透明 + `border-l2`）、Subtle（`quiet`）、Danger（文字错误色 + hover 危险底）；破坏性主操作 = Primary 填充错误色。
   - 焦点环统一为宿主 `--dsw-focus-ring-color`（默认 business-primary）2px，尊重宿主 pointer 抑制。
   - Tag 由胶囊形改为 Fluent 方形（radius-xs 4px），选中态 Accent 填充。
   - Toast 改浮层语义（`toast-bg` + `elevation-panel`）；模态确认改 `elevation-prominent` + radius-md。
   - 全部颜色严格消费宿主 `--dsw-alias-*` token（新增 card-fill / toast / button-* / scrollbar-hover 等），无 hex / 无自建色板。
2. **新增 [`DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md)**（仓库根目录，v1.0）：组件尺寸总表、配色 token 表、字号阶梯、圆角/阴影/焦点规范、按钮变体、表单控件、布局响应式、图标规范、变更工作流；**UI 改动优先参考此文档**。
3. 新增 token 全部核对为宿主 **DEFINED**（非臆造）：`card-fill(-hover)`、`button-primary-fill/hover`、`elevated-fill`、`ghost-active-fill`、`interactive-bg-hover-accent/danger`、`toast-bg/label`、`border-l4`、`scrollbar-hover-l1/l2` 等。

### 验证
- `tools/build.cjs` 断言 11 → **14 条**（新增 Fluent 2 三条：无档外圆角、焦点环用宿主 token、无失效 `borderSubtle` 键）。
- `tools/verify.cjs` **79 PASS / 0 FAIL**（token 白名单同步扩到 40 个 alias）。
- 9 个 JS 文件 `node --check` 全通过；`lib/client.js` 113565 B / 2381 行。

### 未验证（红线不变）
- 视觉改动为源码级，**未在真实 DSH 窗口渲染验证**；需重启 / `Ctrl+R` 后再看三主题下的 Fluent 2 观感。
- Add variable 交互、命令面板、Host 落盘、导入交互等 v0.2.1 清单仍未实测。

## v0.2.1 — 2026-12-05 · 修复「Add variable 白屏」+ 变量命名增强

### 用户实测反馈
1. 重启 DSH 后左侧栏**已出现 QuickPrompt 插件行**（`QP` 图标）—— D19 装载修复与 profile 装配在真实进程中得到确认。
2. 用户裁定 **R3：不恢复独立 Snippets / Inbox 模块**，永久关闭该待裁定项。
3. 新建 Prompt 时点击 **Add variable 整个插件白屏** —— 本版修复。

### 白屏根因（React hooks 规则违反，非样式 / 数据问题）
`qpTextarea` 内部使用 `useRef` + `useEffect`，但它是被**直接当函数调用**的辅助函数，其 hooks 会被 React 计入**调用方组件**。它被用在 `variables.map(...)` 循环和「编辑模板」三元分支里：

- 变量列表 `[] → [1 条]` 时，父组件 hook 数增加 2 → React 抛
  `Rendered more hooks than during the previous render` → 整棵面板树卸载 → 白屏。
- 同一类问题还有两处：`CommandPalette` 的 `if (!open) return null` 写在 `useState` **之前**（打开命令面板必白屏）；
  `PromptDetail` 的提前 `return qpEmpty(...)` 也在 hooks 之前（选中 / 取消选中切换时白屏）。

### 修复
| 位置 | 改动 |
|---|---|
| `src/ui-widgets.js` | 新增真正的组件 `QpTextarea` 承载 `useRef`/`useEffect`；`qpTextarea()` 改为**返回 element 的工厂**，四参数签名不变，所有调用点零改动。hooks 归属子组件 fiber，父组件 hook 数恒定 |
| `src/ui-views.js` · `CommandPalette` | 两个 `useState` 移到提前 return 之前；开 / 关不改变 hook 序列 |
| `src/ui-widgets.js` · `PromptDetail` | hooks 移到提前 return 之前，`p` 为空时用安全默认值（`p ? p.content : ''`、`pid = p ? p.id : null`） |
| `tools/build.cjs` | 新增 2 条构建期断言：`qpTextarea` 体内不得出现 hooks 且必须 `e(QpTextarea, ...)`；Add variable 必须走模板推导命名 |

### 变量逻辑增强（参考 Open Prompt Manager，选择性借鉴）
参考 `jonathanbertholet/promptmanager`（`ARCHITECTURE.md` §Variables）：

| 它的做法 | 本版取舍 |
|---|---|
| `#name#` + `/#([a-zA-Z0-9_]+)#/g`，变量不存数据模型，只在插入时填值 | **不照搬**——产品已确认「仅 `text` 长文本变量 + 同一界面完成设置」需要显式定义；保留 `{{name}}` 语法与 `variables[]` |
| 重复名 → 一个字段、所有出现位置都替换 | **借鉴**：`qpValidatePromptDraft` 新增空名 / 重名 / 非 text 类型校验；`qpRenderTemplate` 原本已按名替换全部位置，并新增断言锁死「不做表达式求值、值里的 `{{` 不二次解析」 |
| 变量字段从模板占位符推导 | **借鉴**：新增 `qpNewVariable(content, variables)`，Add variable 优先取模板中尚未声明的占位符名，否则生成唯一的 `variable_N`；新建表单与详情页共用 |
| 变量名限 ASCII | **不照搬**，保留中文变量名（`{{变量名}}`）；「简单占位符机制、不是模板表达式引擎」的边界一致 |

### 验证
- `node tools/build.cjs` → **11 条**构建断言全绿，`lib/client.js` 110613 bytes / 2346 行。
- `node tools/verify.cjs` → **79 PASS / 0 FAIL**（原 67 + 新增 12）。
- 新增 `§7B Hook-order stability`：带状态的 React stub 按调用序号存取 hook，真实复现「两次渲染 hook 序列不一致」；覆盖 Add variable 连点 3 次、命令面板开合、PromptDetail 选中切换、`qpNewVariable` / 校验 / 渲染边界。
- 附**敏感性反向验证**：在内存中把 `qpTextarea` 换回旧写法，断言 harness 确实检测到 hook 数量增长，证明回归测试不是假阳性。

### 仍未验证（红线不变）
修复为编译期源码 + VM 模拟验证，**尚未在真实 DSH 窗口中点击确认**。请重启 / `Ctrl+R` 后重测 Add variable、命令面板、模板编辑与详情切换；Host 落盘、三主题、快捷键平台投递仍待实测。

---

## v0.2.0 — 2026-12-05 · 完整功能版 + 产品改名

### 改名
- 产品名、package name、bundle id、panel key、Loader 行 id、侧栏 label、图标、诊断标记全部统一为 **QuickPrompt / `quickprompt`**。
- 侧栏图标从 `PH` 改为 `QP`；`icon.svg` 重绘为「提示符 + 闪电」。
- 诊断标记从 `window.__DSH_HUB_CLIENT__` 改为 `window.__DSH_QUICKPROMPT__`。
- `profiles/desktop` 同步：`dependencies` key、`link:` 目标、`dsh.profile.bundles` 末项、
  `node_modules` Junction 目录名；GBK 编码的 `cordis.patch.yml` 未改动（哈希与备份一致）。
- 改名前后均做了完整备份 `../backups/desktop-profile-20261205-194146/`，脚本见 `../tools/rename_to_quickprompt.py`。

### 新增 · Host 侧
- `lib/host-store.js`：`node:fs` 原子持久化（临时文件 + `rename`）、写入串行链、`.bak` 上一版本、
  独立于 Client 的 `validateState()`（拒绝非 `text` 变量 / 重复 id / 悬空 categoryId）。
- `lib/index.js`：`ctx.webServer.register({kind:'prefix',path:'/_dsh/quickprompt',handler})`，
  端点 `GET/POST /state`、`GET /export`、`POST /import`；最小同源围栏；Host 侧导入校验与按 id 合并。
- 权威数据落 `~/.dsh/storages/quickprompt.json`；浏览器不存第二份。

### 新增 · Client 侧
- `src/core.js`：纯函数层 —— 数据归一化 / 校验 / 分类 CRUD / 仅 `text` 长文本变量 /
  占位符扫描与逐段渲染 / 搜索排序分页 / 备份解析与合并 / 三类循环规则展开与完成语义。
- `src/ui-widgets.js`：scoped 控件、单页 Prompt 表单（分类内联新建 + 变量开关 + 变量设置）、
  详情内联变量管理、可编辑原始模板、渲染预览、固定分页条。
- `src/ui-views.js`：Tasks 三视图 + 循环编辑器 + 发生预览 + 批量删除与撤销、
  分类管理、备份与恢复、`shell.overlay` 命令面板、主面板 shell 与响应式降级。
- `src/entry.js`：Host HTTP 桥 Store（乐观更新 + 防抖串行保存 + **只读失败保护**）、
  三个 slot 的 `slots.inject` 注册、静态 `inject = ['slots']` plugin object。
- `tools/build.cjs` / `tools/verify.cjs`：零依赖拼接构建 + 67 项离线验证。

### 契约核验（PHASE 0 最后一项硬阻塞解除）
- 从 `app.asar` 与同 profile 已运行插件实证：`ctx.storageDomain.open` / `ctx.webServer.register` /
  exact Fetch route / `ctx.remote` 无本机先例 / `ctx.configForms` 只适合偏好 / `shell.overlay` pointer events 规则。
- 产出 `../docs/HOST_PERSISTENCE_CONTRACT.md`；`../docs/TECHNICAL_DECISIONS.md` 新增 D17–D22。
- 枚举随包 token sheets，确认 148 个 `--dsw-alias-*`，其中
  `--dsw-alias-state-error-primary` 可用于变量占位符高亮 —— 解掉 `DESIGN.md` §8-2 的未验证项。

### 修正
- 上一版把 Client plugin 的 `inject` 写成函数导致 guard 拒绝、侧栏两次重启都不出现；
  v0.2.0 保持静态数组形态，并去掉「直接 register 兜底」与 `priority`。
- 上一版臆造的 `--dsw-alias-border-base` 已替换为真实存在的 `--dsw-alias-border-l2`；
  清除全部 hex 兜底与字面色值。
- `shell.overlay` 外层 `pointerEvents:'none'`、内层 `'auto'`，符合官方 catalog 的 click-through 约定。

### 已知限制
- 真实 DSH 窗口渲染 / 三主题 / 快捷键平台投递 / 大数据集仍未验证 —— 见 README §6。
- Snippets / Inbox 未建独立数据模型，能力并入 Prompts（待用户裁定）。
- 未采用 `ctx.storageDomain` / `ctx.remote` / `ctx.configForms` / `ctx.shortcuts`，取舍见契约报告 §3。

---

## v0.1.x — PHASE 1 集成 MVP（历史）

最小可装载 bundle：一条 `sidebar.panellist` 行 + 同 id 的 `main` keyed 面板，仅验证注册链路。
两次重启未出现侧栏，排障定位到 Client plugin `inject` 函数形态与直接 register 兜底，
详见 `../docs/PHASE1_LOAD_TEST.md` §9。该版本源码保留在工作区的上一代 bundle 目录中作为历史归档。
