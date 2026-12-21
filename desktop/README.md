# Codex PowerTools

Windows 商店版 Codex · v0.10.5 · MIT

输入框里，模型名旁边的圆环显示当前对话用了多少上下文。把鼠标移到百分比上看明细，移到速度上看最近的请求。单击可以固定，按 Esc 收起。窄窗口里会先省略速度单位，再把两组数字放到单独一行。

点左侧 **PowerTools** 打开概览，按 Esc 返回对话。侧栏收起时，也可以从输入框的明细卡片打开概览。

## 用量与额度

概览默认显示本轮周限额内的用量。没有有效周额度时，改为本周一至今。可切换到今天、昨天、最近 24 小时、本月、最近 30 天、全部时间、当前会话或自定义日期。点「当前会话」按钮可展开上下文分类和最近的生成速度。

- **请求事件** 按模型、会话和结果筛选。时间使用本机时区。会话名由项目目录末级名称和短标识组成。缓存命中率按已知输入量加权，首字延迟仅在每轮第一条请求显示。
- **缓存异常** 只比较同一会话和模型在 3 分钟内的相邻样本。大幅缩短的输入、上下文压缩和缺少读数时跳过判断。提示可从概览或请求事件筛选，不计入错误。
- **缓存约省** 按已定价请求的缓存读取量乘以普通输入与缓存读取单价的正差额。订阅账单不会因此发生变化。
- **错误事件** 提供错误类型、时间和模型摘要。日志未必记录全部失败。健康时间线按有用量的请求占用量与错误事件合计的比例估算，重试另列。
- **额度** 优先显示当前会话的快照，缺失时标明本机最近记录。只显示上报的窗口。过期后等待新记录。竖线标出按时间均匀消耗时的剩余比例。当前会话的有效快照消耗达到 1% 且数据完整时，按本机同期用量除以消耗比例估算满额。不同模型、其他设备或账号会影响估算。
- **价格** 使用 [OpenAI 官方标准价](https://developers.openai.com/api/docs/pricing)，每百万 Token 以美元计。每 24 小时在后台检查，点「重新拉取价格」可随时更新。离线时沿用上次成功取得的单价，首次安装附带一份快照。只请求固定的[公开价格文档](https://developers.openai.com/api/docs/pricing.md)，不附加密钥、会话或本机模型列表。
- 估算按模型名精确匹配。单次输入含缓存超过 272,000 Token 时，支持长上下文定价的模型对整次请求使用长价。缓存读写从普通输入扣除，写入按 30 分钟估算。未公布价格的请求不计入金额。估算不反映订阅账单、加速或折扣。
- **自定义单价** 优先。填 0 表示免费，留空整行恢复官方价。修改单价会重新估算历史用量。刷新官方价格不会改写手填单价。

## 设置

| 分类 | 可调整内容 |
| --- | --- |
| 常规与外观 | 总开关、面板主题与字体、紧凑排版、用户气泡配色和混合强度 |
| 动效与侧栏 | 标题栏入口、工作时流光、额度光环、侧栏创建日期、悬停明细 |
| 统计与增强 | 圆环、速度、额度、提醒阈值、单位、默认时间范围、CLI 用量、每轮用时和底栏统计 |
| 对话工具 | 目录、平滑定位、会话 ID 和终端续聊命令 |
| 系统与维护 | 面板自动刷新、复制配置和导入配置 |

每组都可单独恢复默认。配置 JSON 只包含显示偏好。气泡和统计预览使用示例数据。对话目录使用客户端的提问导航和已加载的回答标题。单轮标注仅匹配最近 250 个已完成且有轮次标识的回复。

本版不接管账号、代理、模型路由、自动审批、会话删除或同步。Antigravity 的宿主插件、侧车模型与更新服务没有随包安装。

## 安装

解压后在安装目录打开 PowerShell。需要常驻托盘时运行以下命令。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

- **正在使用**　装好后，已带调试参数的窗口可以直接连接。普通窗口保持原状。
- **下次退出后重开一次**　在托盘点绿色滑杆选择这项，保存工作后按 **Ctrl+Q** 完全退出。助手通过 Windows 商店应用标识启动同一客户端一次。点「取消本次重开」可撤销。普通关闭窗口可能只会最小化到托盘。
- **自动连接已有窗口**　仅连接已经带 PowerTools 本机调试参数的窗口。直接从商店图标启动时默认没有这些参数。单独开启此项不会关窗或重启。
- **按需启动**　没有登录助手时，运行 `install.cmd` 安装，完全退出客户端后运行 `powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1"`。已选托盘的用户更新时会保留登录项。

升级会清理旧版 PowerTools 额外的开始菜单入口和旧的全局强退开关。保留原版应用和用户的任务栏固定项。Windows 无法激活时会停止，不会回退到直接运行程序文件。

## 冷启动自动接管

在托盘开启「冷启动自动接管」，或安装时加 `-TakeOverNewWindows`。默认关闭。按 Ctrl+Q 后，助手会等你再点原来的白色图标。无需新建快捷方式，任务栏和开始菜单里的普通启动都适用。

- 仅处理助手开始监测后新开的单个商店版窗口。首次发现可见窗口须在进程启动后 30 秒内。可识别商店更新后的 `--codex-update-attempt=<UUID>` 标记。自定义配置目录、未知参数和多个实例会跳过。已带 PowerTools 参数的窗口直接连接。
- 参考 [Codex++ 的会话活动检查](https://github.com/BigPizzaV3/CodexPlusPlus/blob/main/apps/codex-plus-manager/src-tauri/src/auto_takeover.rs#L623)，助手只看 `CODEX_HOME/sessions` 下 `.jsonl` 的修改时间，默认目录为 `%USERPROFILE%\.codex\sessions`。同一目录下的其他 Codex 会话和 CLI 也会计入。不采集全局键盘、鼠标或前台窗口信息。
- 检测到最近 20 秒内有写入，托盘显示「等待 Codex 会话空闲」。每 2 秒复查一次，新写入会重新计时。空闲后复核同一个进程及其窗口，等待时间不计入首次启动时限。暂停、关闭接管、手动退出或进程更换会取消本次等待。无法核实会话目录时跳过接管。
- 助手先请求正常关闭，再用同一商店应用标识重开一次。窗口可能短暂消失。7.5 秒后若进程仍在，助手会复核进程、启动时间、路径、用户会话和开关。如有新写入，继续等到空闲。仅在窗口已隐藏且会话空闲时，才可能强制结束该主进程一次。文件修改时间无法识别未发送的草稿或长期不写日志的任务，**未保存的内容可能丢失**。

## 登录时启动

托盘里开启「登录时启动 ChatGPT」，或者安装时加 `-LaunchAtLogin`。助手只在 Windows 登录时尝试一次。若商店版带着调试参数运行，会直接接回。找不到实例时，助手请求 Windows 打开同一个商店版，登录时可能显示窗口。安装、更新和手动打开助手不会触发登录启动。

平时点 × 关窗，主进程驻留时直接从原图标返回。登录启动和冷启动接管可分别设置。暂停「自动连接已有窗口」会同时暂停这两项。

**登录冲突时允许强退**　默认关闭。若 ChatGPT 独立自启动抢先打开了普通实例，默认保留现状。可在托盘开启此项，或安装时加 `-ResolveLoginConflict`。该选项参考 [Codex++ 的登录复用](https://github.com/BigPizzaV3/CodexPlusPlus/blob/main/apps/codex-plus-manager/src-tauri/src/commands.rs#L4823)和[限时退出处理](https://github.com/BigPizzaV3/CodexPlusPlus/blob/main/apps/codex-plus-manager/src-tauri/src/auto_takeover.rs#L672)。

- 仅检查在 Windows 桌面启动后 90 秒内、与登录助手几乎同时启动的一个普通主进程。采用与冷启动相同的会话空闲条件。已连接、多个实例、自定义参数和无法确认的进程一律跳过。
- 等待 15 秒，后台自启没有主窗口时也会等待。到期仍未退出时，重新核对同一用户会话、进程、启动时间、路径和开关。会话写入期间继续等待，窗口可见时跳过强退。全部符合时最多结束一次该主进程，不结束进程树。**可能丢失尚未写入磁盘的内容**。
- 打开前再次检查是否已有客户端。取消登录启动也会关闭冲突处理。助手不会更改 ChatGPT 的独立启动项或任务栏图标。

## 自动加载状态

启动器会核对 Windows 用户目录和商店版缓存中的 `Codex\web\Codex\DevToolsActivePort`，同时兼容旧版 `Codex\DevToolsActivePort`。只有本机监听进程和浏览器标识都符合当前客户端才会连接。重启助手可以接回已经带参数的 Codex，无需重开对话。

托盘提示 **等待你手动退出** 时可以继续工作。退出后等它自动重开，不用再点任务栏。显示 **已连接 Codex** 后，在左侧插件附近就能看到入口。若重开后没有出现，运行下面的命令检查安装版本、窗口和托盘状态。`LastLaunch` 会保留最近一次切换的时间和结果。

```powershell
powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1" -Check
```

`plain` 表示普通启动，`enhanced` 表示已带本机调试参数。`waiting-for-sidebar` 表示正在等客户端渲染导航，`sidebar-ready` 表示已挂载。客户端更新可能改变界面结构。

助手每次启动都读取商店应用清单。更新期间清单和实际进程不一致时会短暂重试。找不到兼容的运行环境时保留当前窗口。

### 排查启动

在 `%LOCALAPPDATA%\CodexPowerTools\launch.log` 按 `run=` 查找同一次启动。时间为 UTC，`ms` 是当前组件运行毫秒数。约 512 KiB 时轮换，保留上一份 `launch.previous.log`。记录只在本机保存，不记录按键、鼠标坐标、聊天、完整命令行、端口、调试链接或更新标记的值。

| 来源 | 重点字段 |
| --- | --- |
| `src=tray` | `event=launch` 中的进程编号、窗口发现耗时和开关。`candidate=False` 表示未请求冷启动接管。 |
| `src=launcher` | `probe=existing` 表示助手启动前已有窗口。`modes=store-update` 表示识别到更新标记。`event=defer` 表示等待会话空闲，`event=resume` 表示准备复核。`phase=before-close` 和 `phase=timeout` 分别表示关窗前和超时后。 |
| `src=launcher` | `blocked=` 显示停止原因。`sessions-unavailable` 为无法核实会话目录，`still-visible` 为超时后窗口仍可见。`activated=` 和 `attached=` 分别显示商店返回的进程和实际连接的进程。`event=port` 记录本机连接检查结果。 |
| `src=renderer` | `event=targets` 显示匹配的页面数。`event=mount` 分别记录侧栏、输入框、可见性和暂停状态。`event=retry` 显示失败阶段。 |

## 本地数据

- 圆环和速度随当前会话日志写入更新。上下文总量采用客户端记录，分类按 o200k 分词估算。速度按相邻请求间隔扣除可识别的工具时间估算。远程会话和旧日志可能缺项。
- 启动时后台预读 `CODEX_HOME/sessions` 下的用量。再次打开面板先显示上次统计，后台检查变化并补入新记录。无变化时沿用原来的表格和图表。点击右上角可手动刷新。
- 安装版将压缩的本地索引放在 `%LOCALAPPDATA%\CodexPowerTools\cache`。包含项目简称、模型、时间、用量、额度快照、错误类别、散列标识及读取位置。没有聊天正文、完整路径、账号密钥或原始报错。索引工作线程闲置两分钟后退出。退出 PowerTools 后可删除该目录里的 `usage-v1-*.gz`，下次启动会重建。
- 按请求标识去重，新版优先取逐条用量，旧版取累计量变化。面板最多显示最近 60,000 条事件，超出时提示。同名项目会合并，多账号用量可能混合。
- 界面偏好和单价分别存放在本机的 `codex-powertools.display.v1` 和 `codex-powertools.prices.v1`。工具不修改 Codex 安装包、账号、聊天记录或 `config.toml`。
- 增强模式在 Codex 运行期间开放随机的 `127.0.0.1` 调试端口。启动器核对端口、进程和客户端目录。其他本机进程仍可能通过该端口访问客户端，请只在可信设备上启用。退出助手不会关闭已打开的调试端口，请完整退出 Codex。

## 卸载

运行 `%LOCALAPPDATA%\CodexPowerTools\uninstall.cmd` 移除本工具的登录项和旧版专用快捷方式。完全退出 Codex 后可删除该目录。下次从原图标启动即可恢复普通模式。

## 开发

构建后用 `desktop/test-port.ps1` 检查新旧目录及过期记录。在已启用两项读数、有用量记录的对话中运行 `desktop/test-live.ps1`。加 `-Panel` 短暂打开设置再返回，或加 `-History` 等待本机用量加载并核验页面。测试不改开关。`npm run test:desktop` 包含 100%、150%、200% 缩放下的布局测试。

仓库根目录依次执行 `npm ci`、`npm run build` 和 `npm run build:desktop`。Windows 安装包位于 `desktop/dist`。安装优先使用 Codex 自带的 Node.js，备用版本要求 22.14 或以上。可选托盘使用系统 .NET Framework 编译。

`npm run test:desktop` 使用本机 Chrome 和示例数据做离线测试。`desktop/test-launch.ps1` 测试启动保护逻辑。`desktop/test-windows.ps1` 用独立空白配置启动真实客户端，若需要登录则跳过登录后的交互测试。

基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools)，参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) 的交互和 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus) 的启动判断。Phosphor、Inter 和 Noto Sans SC 的授权见 licenses。
