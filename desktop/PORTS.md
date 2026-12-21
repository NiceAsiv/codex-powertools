# 从 Agy 和 Codex++ 到 Codex PowerTools

对照 [Agy Powertools 的配置说明](https://github.com/WhiteBr1ck/agy-powertools#配置说明) 和 [Codex++ 的增强设置](https://github.com/BigPizzaV3/CodexPlusPlus/blob/main/crates/codex-plus-core/assets/enhancement-settings.json)，这里列出 Windows 桌面版 0.10.9 中的对应入口。两款原工具都不需要运行。

## 在哪里找

| 想做的事 | 在 PowerTools 里打开 | 在 Codex 中的表现 |
| --- | --- | --- |
| 跟随 Codex 语言 | 设置 → 常规与外观 → 语言 | 简体中文或英文，可单独指定。托盘共用该偏好 |
| 比较模型指纹 | 设置 → 统计与增强 → Dubias，也可从上下文明细打开 | 复用本机登录和当前会话最近生效的设置。手动发起三次临时请求，结果只描述新样本 |
| 调整连接行为 | Windows 托盘 → 启动选项 | 分别控制启动时自动重连、登录启动和登录冲突处理。自动连接总开关保留各项偏好 |
| 看今天或本轮用了多少 | 概览 → 时间范围 | 汇总所选时段内本机全部会话。要单看当前会话，在请求或错误事件中筛选 |
| 区分用量来源 | 设置 → 统计与增强 → 合并统计其他来源用量 | 默认合并 CLI、子智能体和后台审核。点概览里的来源可查看对应请求 |
| 在概览看剩余额度 | 设置 → 统计与增强 → 概览显示账号额度 | 取所选来源最近上报的快照。只显示有效窗口，默认关闭 |
| 演示时隐藏项目名 | 设置 → 统计与增强 → 隐藏项目名称 | 面板、筛选和复制的错误摘要使用编号，不修改原始日志 |
| 调整费用口径 | 设置 → 统计与增强 → 概览与费用 | 选择自定义优先或仅官方价。可手填汇率显示人民币，单价仍以美元保存 |
| 只看图标 | 设置 → 统计与增强 → 仅显示图标 | 可以和静谧灰配色同时开启 |
| 找出用量高的项目 | 概览 → 项目用量统计 | 切换 Token、次数、费用，点项目名进入请求事件 |
| 看最近一次请求 | 请求事件 | 每页 40 条，可按会话、模型、结果或关键字筛选 |
| 排查缓存下降 | 概览 → 缓存异常 | 参考 [Agy 缓存判断](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/dashboard.mjs#L466)，按模型和本地会话分开比较，压缩后重置 |
| 估算缓存节省 | 概览 → 估算费用 | 参考 [Agy 单价差额](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/pricing.mjs#L85)，沿用当前模型的长短上下文定价或自定义单价 |
| 看额度消耗节奏 | 额度 | 参考 [Agy 额度面板](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/native-panels.js)，竖线标出匀速参考值，已用至少 1% 时估算满额用量 |
| 在输入框边缘看余额 | 设置 → 动效与侧栏 → 输入框额度光环 | 参考 [Agy 光环](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/native-ui.js#L10269)，关闭时移除，只使用当前会话有效额度 |
| 排查错误 | 错误事件 | 只显示脱敏的类别与时间，可复制摘要 |
| 看还能用多少 | 额度 | 显示上报的 5 小时或周窗口和重置时间。切换账号后留意快照时间 |
| 换算费用 | 价格 | 逐笔匹配 [OpenAI 服务档位和上下文价格](https://developers.openai.com/api/docs/pricing)，缓存读取、30 分钟写入和 12 小时写入分别计价。保留本机自定义价格，自动刷新失败时沿用已有快照 |
| 改气泡或收紧段落 | 设置 → 常规与外观 | 可调颜色及浓度，独立预览。字体设置仅作用于面板 |
| 显示工作状态 | 设置 → 动效与侧栏 | 开启生成时流光、标题栏入口或侧栏日期 |
| 只留圆环或同时看额度 | 设置 → 统计与增强 | 圆环、速度可独立开关，可加剩余额度指示器。双环需要两条有效快照 |
| 精简指标浮窗 | 设置 → 统计与增强 → 指标浮窗 | 图表默认开启。Dubias 入口和底部工具栏独立控制，默认关闭。使用下方目录和续聊操作前，先开启工具栏 |
| 查看每轮耗时和费用 | 设置 → 统计与增强 | 打开每轮用时或每轮底栏统计，返回对话查看。仅在每次请求都可计价时显示总费用 |
| 跳回某次提问 | 圆环或速度 → 目录 | 使用客户端自带的提问索引，回答标题仅限已加载部分 |
| 在终端接着聊 | 圆环或速度 → 续聊 | 复制当前会话的 `codex resume` 命令，由用户决定何时执行 |
| 移动设置 | 设置 → 系统与维护 | 复制显示配置，在另一台设备粘贴导入。不会带走对话、账号、单价和更新偏好 |
| 检查更新 | 设置 → 系统与维护 | 参考 Agy 的[定时检查](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/updates.mjs)，从本仓库的稳定版下载，空闲时切换兼容模块 |

## 适配范围

面板更新参考 Agy 的[版本检查](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/native-ui.js)与[菜单组件](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/native-panels.js)。价格刷新参考它的[本地快照与在线更新](https://github.com/WhiteBr1ck/agy-powertools/blob/main/lib/pricing.mjs)，数据源换成 OpenAI 的公开价表。

- 本机支持桌面与 CLI 用量合并。统计口径、保留范围和误差见[数据说明](README.md#数据说明)。
- 消息气泡、轮次标注、侧栏日期和标题栏入口依赖 Codex 界面标记。客户端不提供对应标记时跳过，保留原生界面。
- 暂未迁移自定义 CSS、Office 预览、跨设备同步、全文索引和会话导出。
- 原有的账号、代理、模型与供应商选择、工作树切换、工具批准、会话分支和删除仍由 Codex 管理。没有引入 Agy 的网络服务、外部模型调用或 Codex++ 的扩展市场。
