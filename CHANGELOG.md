# 更新日志

## v0.10.12

[简体中文](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.12/README.md) · [English](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.12/README.en.md)

### Windows 桌面版

**升级方式**　此版本更新了 Windows 托盘助手。从 v0.10.11 或更早版本升级，请先从托盘退出 PowerTools，再运行 `Codex-PowerTools-v0.10.12-Setup.exe`。Codex 可以保持打开。

- **回复测速**　底栏用 ≈ 标记生成中的估算值，长回复降低采样频率。完成后按本机会话日志校准，历史统计只采用有效计时。「请求事件」分列显示正文速度与请求吞吐量。
- **空闲内存**　当前会话按新增日志行更新。关闭面板后，历史索引和上下文分词线程在完成工作并闲置约 8 秒后退出。再次打开概览时先显示缓存，重新展开上下文分类可能需要短暂等待。
- **界面**　修复面板和浮窗未跟随 Codex 深浅主题切换、侧栏入口残留选中底色的问题。
- **Windows 启动**　重开前再次检查客户端进程，避免在退出清理期间重复启动。对带有点击跳转参数的启动保留原窗口，并在托盘提示重新连接。

### Windows desktop

**Upgrade**　This release updates the native Windows tray helper. If you use v0.10.11 or earlier, quit PowerTools from the tray and run `Codex-PowerTools-v0.10.12-Setup.exe`. Codex can stay open.

- **Reply speed**　The composer marks live estimates with ≈ and samples long replies less often. Once a reply finishes, PowerTools uses local log timing. Only valid completed measurements enter reply speed history. **Requests** separates reply speed from request throughput.
- **Idle memory**　PowerTools reads new log lines incrementally. After the panel closes and outstanding work finishes, the history and tokenizer workers exit after about eight idle seconds. Overview reopens with cached data. Context details may take a moment to reload.
- **Appearance**　The panel and popovers follow light and dark mode changes in Codex. The sidebar entry clears its highlight when inactive.
- **Windows startup**　The helper rechecks running clients before reopening Codex to avoid duplicate launches during shutdown. It preserves windows opened with a click target and shows reconnection guidance in the tray.

## v0.10.11

[简体中文](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.11/README.md) · [English](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.11/README.en.md)

### Windows 桌面版

**升级方式**　此版本更新了原生托盘助手。从 v0.10.10 或更早版本升级，请下载并运行 `Codex-PowerTools-v0.10.11-Setup.exe`。安装器保留现有的登录偏好。安装前请先保存工作。

- **启动与连接**　双击托盘图标可显示 Codex 窗口。登录启动和自动重开选项移至「设置 → 系统与维护 → 启动与连接」。强制退出选项默认关闭，单独放在高级选项中。
- **慢启动处理**　启用自动重开且关闭强退时，助手等待主界面报告就绪，再核对前台焦点和本机会话状态。启动后 45 秒内无法确认时保留窗口。普通窗口重开时仍可能短暂闪屏。
- **一次重开**　若普通窗口还未连接，在托盘选择「下次退出后重开一次」，保存工作后按 Ctrl+Q。助手等待客户端完全退出后再打开同一个商店版应用。窗口仅隐藏到后台时不会重复启动。
- **界面加载**　侧栏和输入框分批出现时分别挂载，启动阶段结束后恢复常规检查频率。连接前核对本机监听进程和浏览器端点，排除快捷聊天和悬浮窗口。

### Windows desktop

**Upgrade**　This version updates the native tray helper. To upgrade from v0.10.10 or earlier, save your work and run `Codex-PowerTools-v0.10.11-Setup.exe`. The installer keeps your sign-in preferences.

- **Startup and connection**　Double-click the tray icon to show Codex. Configure sign-in and automatic reopening under **Settings → System → Startup and connection**. Force-quit options are under **Advanced** and off by default.
- **Slow starts**　With automatic reopening enabled and forced exit off, the helper waits for the main interface to report readiness before checking focus and local session activity. It leaves the window open if it cannot confirm readiness within 45 seconds of launch. Reopening an ordinary window can still cause a brief flash.
- **One-time restart**　If an ordinary window is disconnected, choose **Reopen once after quitting** in the tray, save your work and press Ctrl+Q. The helper waits for the client to exit before starting the same Store app. Hiding a window leaves the existing process running.
- **Interface loading**　The sidebar and composer can attach independently as they appear. Polling returns to its normal interval after startup. Connection checks verify the local listener and browser endpoint and exclude quick chat and overlay windows.

## v0.10.10

[简体中文](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.10/README.md) · [English](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.10/README.en.md)

### Windows 桌面版

- **正文速度**　底栏显示最近一条有可靠计时的完整回复。工具调用期间保留上次读数。请求吞吐量移至「更多统计」。
- **统计完整性**　在概览中分别查看请求、回合和工具的成功率及样本数，核对价格、缓存、计时覆盖和日志缺口。用量不完整或额度快照过期时暂停推算。
- **错误归组**　同一会话和模型下，间隔不超过 3 分钟的连续断流与重试可展开查看。切到「明细」逐条核对。新增「仅回合失败」筛选，修复超长工具输出导致失败状态遗漏的问题。
- **用量汇总**　覆盖所选时间和来源内的全部已索引记录。明细每页 40 条。同名项目按工作目录区分。修复新旧日志重复计数、异常间隔抬高吞吐量和跨日后统计范围未更新的问题。
- **设置与价格**　设置按六组排列，支持 Ctrl+F 搜索、查看已修改项和逐项恢复。自定义单价按速度档保留临时草稿。切换币种或计数单位后，每轮统计同步刷新。

**升级**　打开「设置 → 系统与维护 → 检查更新」。兼容的版本可在会话空闲时热更新。首次安装、从 v0.10.7 或更早版本升级，或面板提示手动安装时，请下载 Windows ZIP 和同名 `.sha256` 文件。核对 SHA-256 后完整解压，在解压目录运行 `powershell.exe -NoProfile -File .\install.ps1 -EnableTray`。

### Windows desktop

- **Reply speed** now shows the latest complete reply with reliable text timing. Tool calls preserve the last reading. Request throughput is available under **More statistics**.
- **Data integrity** reports request, turn, and tool success rates with sample sizes. Check pricing, cache and timing coverage alongside gaps in the local index. Incomplete usage or a stale snapshot pauses quota projections.
- **Errors** groups consecutive disconnections and retries up to three minutes apart within each session and model. Expand a group, switch to **Details**, or filter for **Turn-only failure**. Long tool output no longer hides failed commands.
- **Usage totals** include all indexed records in the selected period and sources. Event tables show 40 rows per page. Working directories distinguish projects with identical names. Fixes cover duplicate usage across log formats, timing outliers, and stale date ranges after midnight.
- **Settings and pricing** now support six settings groups, Ctrl+F search, a **Modified** filter, individual resets, and in-memory rate drafts per service tier. Per-turn statistics refresh when currency or display units change.

**Upgrade**　Select **Settings → System → Check for updates**. Compatible updates can apply when sessions are idle. For new installations, v0.10.7 or earlier, or a requested manual upgrade, download the Windows ZIP and matching `.sha256` file. Verify the checksum, extract the full archive, and run `powershell.exe -NoProfile -File .\install.ps1 -EnableTray` in the extracted directory.

## v0.10.9

[简体中文](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.9/README.md) · [English](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.9/README.en.md)

### Windows 桌面版

- **输入框**　上下文圆环和百分比随占用率渐变，默认 60% 以内为绿色，80% 为琥珀色，95% 起为红色。悬停或固定浮窗时，速度图标与数字保持同色。
- **指标浮窗**　生成期间保留上一份完整分类，保持浮窗高度、展开项和滚动位置。在「设置 → 统计与增强」可独立控制图表、Dubias 快捷入口和底部工具栏，默认只显示图表。
- **价格**　支持按服务档位和上下文长度查价。逐笔估算将缓存读取、30 分钟写入和 12 小时写入分开计算。查价时切换档位不会改变历史估算。
- **模型检测**　在「设置 → 统计与增强 → Dubias」按需运行。每次会提交三次临时请求，消耗账号额度。候选排名仅反映新样本与参考库的相似度。
- **语言与托盘**　默认跟随 Codex，支持简体中文和英文。托盘保留自动连接总开关，重连和登录偏好移至「启动选项」。

**安装与升级**　下载 Windows ZIP 和同名 `.sha256` 文件，核对 SHA-256 后完整解压。在解压目录运行 `powershell.exe -NoProfile -File .\install.ps1 -EnableTray`。从 v0.10.7 或更早版本升级需手动安装一次。后续可在「设置 → 系统与维护」检查更新。

### Windows desktop

- **Composer** — The context ring shifts from green through amber to red. The default thresholds are 60%, 80%, and 95%. The speed icon and value retain their color when you hover or pin the panel.
- **Popovers** — Live updates keep the last complete breakdown, expanded categories, and scroll position. Charts, the Dubias shortcut, and the toolbar have separate switches.
- **Pricing** — Compare rates by service tier and context length. Estimates account for cache reads and separate 30-minute and 12-hour writes.
- **Dubias** — Each optional test sends three temporary requests that count toward your quota. Rankings describe the new samples only.
- **Language and tray** — PowerTools follows the Codex locale or uses your choice of Simplified Chinese or English. The tray groups launch preferences under **Startup options**.

**Installation** — Download the Windows ZIP and matching `.sha256` file. Verify the hash, extract the archive, and run `powershell.exe -NoProfile -File .\install.ps1 -EnableTray` in the extracted folder. Users on v0.10.7 or earlier need one manual upgrade. For later releases, use **Settings → System → Check for updates**.

## v0.10.8

**Windows 桌面版** · 在「设置 → 系统与维护」里检查更新。

- 默认每 12 小时检查一次 [GitHub 稳定版](https://github.com/NiceAsiv/codex-powertools/releases/latest)。也可以手动检查、下载或取消。
- 打开「空闲时自动热更新」后，关闭面板，等本机会话空闲即可更新。保留窗口、草稿和原生图标。
- 下载后核对包名和 SHA-256。新版挂载失败会退回旧版。涉及托盘、启动器或跨主版本的更新会提示手动安装。

v0.10.7 及更早的版本请先手动安装一次带更新功能的版本。

## v0.10.7

**Windows 桌面版** · 在侧栏打开 PowerTools，按时间查看本机全部会话的用量。

### 用量与设置

- 概览显示主会话数和项目数。点项目或用量来源查看请求明细。单个会话可在「请求事件」和「错误事件」中筛选。
- CLI、子智能体和后台审核可以分别计入。子智能体和审核用量不增加主会话数。升级时保留原有统计缓存。
- 在「设置 → 统计与增强」里可显示剩余额度、隐藏项目名、切换计价方式，或填写汇率查看人民币估算。每轮底栏可显示模型、Token 和费用。

### 启动与连接

- 托盘助手更早检查新窗口，区分后台初始化和进行中的会话。窗口重新显示或会话仍在写入时，先等空闲再试。原生任务栏图标保持不变。
- 冷启动自动接管默认关闭。开启后，普通窗口可能短暂关闭再重开。超时后可能结束已隐藏的进程，请先保存工作。

### 安装与升级

下载本页下方的 **Codex-PowerTools-v0.10.7-Windows.zip**，完整解压。在解压目录打开 PowerShell，运行 `powershell.exe -NoProfile -File .\install.ps1 -EnableTray`。已有托盘助手的用户也可以直接运行 `install.cmd` 升级。

首次连接时，在托盘选「下次退出后重开一次」，保存工作再按 **Ctrl+Q**。已连接的客户端升级时可保持打开。增强模式会启用本机调试端口，请仅在可信电脑上使用。

[安装说明](https://github.com/NiceAsiv/codex-powertools/blob/v0.10.7/desktop/README.md) · [界面预览](https://github.com/NiceAsiv/codex-powertools/tree/v0.10.7#用量与设置)

## v0.6.1

- 上下文浮窗展示 Dubias 独立检测的候选、置信度、样本数和时间，可进入模型检测页。仅查看不消耗额度。
- 新检测按会话、模型、推理强度及服务档位匹配，旧版摘要注明同模型历史结果。

## v0.6.0

- 新增 Dubias 模型检测页，复用本机 Codex 登录和会话模型设置，一键发起三次临时请求。
- 官方 SDK 本地评分，可停止采样，保留最近一次检测摘要。检测消耗模型额度，结果仅供参考。

## v0.5.1

- 请求事件在模型名旁显示带闪电图标的 Fast 标记，按请求当时的优先服务设置识别。

## v0.5.0

- 新增 Windows 桌面快捷方式，使用默认账户和客户端自带运行时。
- 不修改原图标，不添加托盘或自启动。首次启用请下载发布包并运行 install.cmd，完全退出 Codex 后从 Codex PowerTools 启动。

## v0.4.3

- 修复包含大量图片或跨读取块的压缩记录被跳过、压缩次数显示偏低的问题。
- “其他开销”按相邻请求的用量变化拆分，区分首轮、用户与工具含图请求、推理输出和其余差额。
- 悬停分类与明细可查看完整 Token 数，采用上游最大余数法校准合计。

## v0.4.0

- 上下文浮窗沿用原版可展开的分类行。按本地可见的消息、提示、工具定义、技能、插件和规则估算占用，未归类消耗单列。
- 子智能体按父子关系显示模型、独立上下文、累计 Token、缓存率、估算速度和参考成本。可在统计与增强中关闭。
- 修复首次打开账户菜单时工作区行延迟挂载导致额度卡缺失的问题。

## v0.3.0

- 在设置的“关于”区域检查并直接安装稳定版或测试版，显示下载、校验与安装状态。
- 新增默认关闭的“空闲时自动热更新”，只自动安装同一主版本，保留当前客户端和登录目录。
- 新版通过就绪检查后切换，启动失败自动恢复旧版。
- 对齐底栏圆环与速度表的主题悬停颜色、图标、间距和告警阈值。

## v0.2.1

- 修复本地版本领先时误报已是最新稳定版的问题，升级后重新检查版本。
- 优化更新日志的折叠布局、内边距和版本分隔线。

## v0.2.0

- 设置页沿用上游六分类导航，各分类底部共享版本、检查更新与折叠更新日志。
- 增加底栏指标、侧栏账户、隐私、字体、动效、诊断和恢复默认设置。
- 每 12 小时检查一次 GitHub 稳定版，可关闭。安装仍需手动执行。

## v0.1.1

- 关闭增强窗口或执行单次检测后，自动结束日志线程，避免 Node 进程驻留。

## v0.1.0

- 在 Codex 桌面端显示上下文使用量、生成速度和会话统计。
- 通过侧边栏打开概览、请求事件、错误事件、账号与额度、价格及设置。
- 原生账户菜单显示套餐、剩余额度与重置时间，单个额度窗口占满整行。
- 设置中的“关于”提供离线更新日志和 GitHub 稳定版检查。
- Windows 发布包支持 SHA-256 校验和独立更新。
