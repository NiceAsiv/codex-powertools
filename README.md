# codex-powertools

本 fork 的 [Windows 独立版 0.7.0](desktop/README.md) 将上下文占用和生成速度放在模型选择器旁，并在侧栏添加 **PowerTools**。面板提供用量概览、上下文明细、会话统计和显示设置。无需其他扩展宿主，使用本地 Node.js 和随包字体。

![独立版用量概览，使用示例数据](desktop/overview.png)

在仓库根目录运行 `npm ci`、`npm run build` 和 `npm run build:desktop`，使用 `desktop/dist/install.cmd` 安装。保存工作并完全退出普通 Codex 后，从桌面 **Codex PowerTools** 打开。增强启动使用本机回环调试端口，详见[实现与安全说明](desktop/README.md)。从普通图标启动仍为原版。

当前独立版在 `desktop/` 下维护。下文为 [citizenll 上游](https://github.com/citizenll/codex-powertools) 的原始版本说明，下载链接、版本和功能属于上游。

## 上游 Codex PowerTools

[![CI](https://github.com/citizenll/codex-powertools/actions/workflows/release.yml/badge.svg)](https://github.com/citizenll/codex-powertools/actions/workflows/release.yml) · [下载稳定版](https://github.com/citizenll/codex-powertools/releases/latest) · [更新日志](CHANGELOG.md) · [MIT](LICENSE)

Windows 上的非官方 Codex 桌面增强工具。通过本机 CDP 在默认账户窗口挂载界面，保留应用安装文件。

- 输入框附近显示上下文、生成速度和会话统计。
- 侧边栏 **PowerTools** 打开七页管理面板，支持请求筛选、错误查看、项目统计、价格和额度估算。
- 原生账户菜单顶部显示套餐、剩余额度和重置倒计时。账户操作交给原生菜单。
- **设置 → 关于** 可离线查看版本历史，点击 **检查更新** 查询 GitHub 发布版本。默认每 12 小时自动检查一次，可在任意分类底部关闭。

## Dubias 模型检测

打开已有回复的 OpenAI 会话，在 PowerTools → 模型检测核对目标，点击一键检测。读取当前会话最近记录的模型设置，使用商店版自带的 Codex CLI 和本机 ChatGPT 登录，在空目录中依次发起 3 个临时只读请求。无需填写 API Key。会消耗额度，停止无法退回已发出请求的用量。自定义供应商暂不支持。

使用 [Dubias 官方 SDK](https://lm.ikale.io/docs/sdk/) 生成挑战并在本机评分。SDK 会联网下载、缓存和定期刷新参考库。只将最近一次检测的模型、时间和排名摘要保存在 work/dubias-last.json。临时请求不携带本次对话历史。CLI 与桌面端的路由和系统提示可能不同，排名只表示与库内候选的相似程度，不能用于认证历史回复。

## 交给 Agent 安装

可以把这段话交给有本机 PowerShell 权限的 Agent。

> 请按 https://github.com/citizenll/codex-powertools 的 README 校验并安装 Windows 发布包，检查快捷方式和 start.ps1 -Check 输出。保留所有已打开的窗口，勿复制登录数据。

## 安装发布版

Windows 10/11 商店版 OpenAI.Codex。当前客户端自带 Node.js，优先使用它，缺失时可使用系统 Node.js 22.14+。无需管理员权限。

1. 从上方稳定版下载 codex-powertools-windows.zip，核对 SHA-256，确认可信后如有需要在压缩包属性中解除锁定，再完整解压。
2. 双击 install.cmd，桌面会新增 **Codex PowerTools**。原图标保持普通模式，无托盘、无开机启动。旧版用户也需执行一次安装才能获得新入口。
3. 保存工作并完全退出普通 Codex，再双击增强快捷方式。它使用原客户端默认配置，沿用有效登录，不迁移旧版独立窗口的账号。若普通窗口仍在运行，可以退出后点重试。恢复普通模式请完全退出后用原图标。

**注意** 增强模式在默认账户窗口开启随机本机调试端口，本机其他进程可能控制已登录窗口。仅在可信电脑使用。

### Agent 安装

在 Windows PowerShell 中执行以下命令。下载前确认仓库名，校验失败就停止。校验文件与压缩包来自同一发布页，可检查下载完整性。

```powershell
$ErrorActionPreference = 'Stop'
if (!(Get-AppxPackage OpenAI.Codex)) { throw 'Install Codex Desktop first' }
$dir = Join-Path $env:LOCALAPPDATA 'CodexPowerTools'
$tmp = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
$url = 'https://github.com/citizenll/codex-powertools/releases/latest/download/codex-powertools-windows.zip'
Invoke-WebRequest -UseBasicParsing $url -OutFile "$tmp\app.zip"
Invoke-WebRequest -UseBasicParsing "$url.sha256" -OutFile "$tmp\hash.txt"
if ((Get-FileHash "$tmp\app.zip" -Algorithm SHA256).Hash -ne (Get-Content "$tmp\hash.txt" -Raw).Trim()) { throw 'SHA256 mismatch' }
Expand-Archive "$tmp\app.zip" "$tmp\pkg"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$tmp\pkg\install.ps1"
if ($LASTEXITCODE) { throw "Installation failed" }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "$dir\start.ps1" -Check
```

检查通过后从桌面启动，在侧边栏 PowerTools 的设置中核对版本。

## 更新、回退和卸载

从 v0.3.0 开始，前往 **设置 → 任意分类底部的关于 → 检查更新 → 立即更新**。手动安装会立即替换增强组件，不重启 Codex，不修改会话文件。稳定版只接收正式版本，测试版也接收 beta、rc 和 alpha 预发布。切回稳定版不强制降级。

**空闲时自动热更新** 默认关闭。先启用启动时自动检查，再开启该开关。仅同一主版本可以自动安装。根据本机可见的会话日志和界面状态判定，近期日志写入、未结束的任务、状态无法读取都会延后安装，连续空闲 15 秒后才开始，切换前再次检查。探测范围包含过去 24 小时活跃的本机会话，无法保证覆盖远程任务。检查更新会访问 GitHub，启用自动安装表示信任该仓库的发布包。

更新仅从本仓库下载，限制大小并核对 SHA-256 和包内版本。在 work/releases 的独立版本目录加载新版，收到就绪信号才更新 work/active.json。启动失败或切换超时会退回上一版。需要恢复随包版本时，先停止脚本，将 work/active.json 改名后重新启动。源码模式同样使用版本目录，保留 Git 工作区。

卸载时完全退出 Codex，双击安装目录 %LOCALAPPDATA%\CodexPowerTools 下的 uninstall.cmd 移除专用快捷方式。确认无需保留 work 后可手动删除该目录。

## 设置分类

常规与外观控制增强和字体，动效与侧栏控制动画和账户入口，统计与增强控制底栏指标及事件范围，账号与网络控制账户卡和名称遮罩，系统与维护控制刷新与重置，高级功能提供日志诊断。关于和更新日志在各分类底部共用。

## 上下文与子智能体

悬停上下文圆环，展开消息、系统提示、系统工具、MCP 工具、技能或其他有数据的分类。插件在本机用 o200k_base 对最近一次压缩保留的上下文和后续可见文本分词。带命名空间的插件技能清单归入插件。工具定义按名称拆分，调用与返回归入消息。仅按日志可观察内容估算，无法还原服务端隐藏提示、图片和加密内容的具体开销。估算不足的差额归入其他开销，超出总量时等比校准。总量使用最近一条用量记录。分词器来自 gpt-tokenizer，发布包附带许可。

展开“其他开销”可查看从最近一次压缩起的净差额。每次请求的输入差额按本次输入减上次总量、再减新增可见输入计算。含图片的请求按用户、工具或混合来源分组，首轮单列。输出侧区分日志报告的推理输出与扣除可见输出后的差额。这些是用量变动的归因，不能据此断言图片的计费量或推理的实际驻留量。存在负差时按上游最大余数法校准，确保分项合计与总额一致。缺少输入输出字段时保留未分项提示。

通过只读方式查询本机 state_*.sqlite 的父子索引，并从 sessions 中的会话元数据补充关系。子会话独立展示，主窗口占用不累加子智能体的独立上下文。速度浮窗另列子会话汇总。日志缺失时只展示可用的索引信息。概览按时间范围汇总实际日志，沿用请求 ID 去重。没有子会话时不会显示空列表。可在设置的统计与增强中关闭子智能体统计。

## 数据和限制

- 使用默认配置目录和随机本机调试端口。本机其他进程可能通过调试端口控制该窗口。不要转发端口、共享 work、上传带私人内容的预览或日志。停止 Node 后仍需关闭增强窗口才能关闭调试端口。
- 从 CODEX_HOME 或用户目录下的 .codex 读取 sessions 和模型缓存。界面在本机处理统计。刷新价格会访问 OpenAI 开发者文档，检查版本会访问 GitHub。两者都不需要粘贴令牌。
- 速度根据日志时间间隔估算，费用使用模型参考价格，额度推算受窗口和可用历史影响。实际扣费与额度以服务端为准。桌面端更新可能改变 DOM 或启动路径。
- 启动失败时执行上述 -Check 检查。开发者可使用 start-isolated.ps1 和系统 Node.js 在 work/cdp 独立调试。

## 源码开发

Windows 环境安装 Node.js 22.14+、Git 和 Microsoft Edge。仓库已包含提取的上游组件，正常构建无需克隆原版。

```powershell
git clone https://github.com/citizenll/codex-powertools.git
Set-Location codex-powertools
npm ci
npm run build
npm test
.\start.ps1
```

源码更新使用 `git pull --ff-only`、`npm ci` 和 `npm run build`，重新启动。开发用 `npm run extract` 与 `node sync-upstream.mjs` 需要相邻的 agy-powertools 源码，运行前请保存本地修改。

## 维护者发布

main 和 PR 触发 Windows 构建、Edge 测试及打包。可运行 `.\scripts\package.ps1` 本地检查 dist。发布时用 `npm version patch --no-git-tag-version` 更新清单，按 CHANGELOG.md 格式在顶部添加对应的二级标题和列表，提交并推送 main。测试通过后对该提交创建并推送 vX.Y.Z 标签。Actions 校验标签、版本和日志后发布 ZIP、SHA-256 文件和对应日志。

## 致谢

移植自 [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) 的面板、样式、统计逻辑和版本比较，保留 [原版 MIT 许可](lib/LICENSE-agy)。字体和图标许可见 ui/LICENSE-font 与 ui/LICENSE-icons。发布包附带 React、React DOM、Scheduler 许可。
