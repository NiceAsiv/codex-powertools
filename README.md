# Codex PowerTools

[![CI](https://github.com/citizenll/codex-powertools/actions/workflows/release.yml/badge.svg)](https://github.com/citizenll/codex-powertools/actions/workflows/release.yml) · [下载稳定版](https://github.com/citizenll/codex-powertools/releases/latest) · [更新日志](CHANGELOG.md) · [MIT](LICENSE)

Windows 上的非官方 Codex 桌面增强工具。通过本机 CDP 在独立的桌面窗口挂载界面，保留应用安装文件。

- 输入框附近显示上下文、生成速度和会话统计。
- 侧边栏 **PowerTools** 打开六页管理面板，支持请求筛选、错误查看、项目统计、价格和额度估算。
- 原生账户菜单顶部显示套餐、剩余额度和重置倒计时。账户操作交给原生菜单。
- **设置 → 关于** 可离线查看版本历史，点击 **检查更新** 查询 GitHub 发布版本。默认每 12 小时自动检查一次，可在任意分类底部关闭。

## 交给 Agent 安装

可以把这段话交给有本机 PowerShell 权限的 Agent。

> 请阅读 https://github.com/citizenll/codex-powertools 的 README，按“安装发布版”检查环境、下载并校验 Windows 包，在独立目录启动，检查侧边栏 PowerTools 和设置中的版本。已有安装按更新流程处理。保留现有 Codex 窗口和用户数据。需要登录时交给我操作。

## 安装发布版

需要 Windows 10/11、已安装的 OpenAI.Codex 桌面应用、Node.js 22.14 或更高版本和 PowerShell。发布包已包含编译好的界面，无需 npm install、Git 或 GitHub 账号。使用普通用户权限。只在可信设备上开启调试。

在 PowerShell 中执行以下命令。下载前确认仓库名，校验失败就停止。校验文件与压缩包来自同一发布页，可检查下载完整性。

```powershell
$ErrorActionPreference = 'Stop'
if (!(Get-AppxPackage OpenAI.Codex)) { throw 'Install Codex Desktop first' }
if ([version](node -p process.versions.node) -lt [version]'22.14.0') { throw 'Install Node.js 22.14+' }
$dir = Join-Path $env:LOCALAPPDATA 'CodexPowerTools'
if (Test-Path $dir) { throw 'Directory exists. Follow the update instructions.' }
$tmp = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $tmp | Out-Null
$url = 'https://github.com/citizenll/codex-powertools/releases/latest/download/codex-powertools-windows.zip'
Invoke-WebRequest -UseBasicParsing $url -OutFile "$tmp\app.zip"
Invoke-WebRequest -UseBasicParsing "$url.sha256" -OutFile "$tmp\hash.txt"
if ((Get-FileHash "$tmp\app.zip" -Algorithm SHA256).Hash -ne (Get-Content "$tmp\hash.txt" -Raw).Trim()) { throw 'SHA256 mismatch' }
Expand-Archive "$tmp\app.zip" $dir
Set-Location $dir
node --check main.mjs
if ($LASTEXITCODE) { throw 'Check Node.js version' }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\start.ps1
```

启动脚本会保持运行。首次打开可能需要在独立窗口登录。等待侧边栏出现 PowerTools，打开 **设置 → 关于** 核对版本。发起一次对话后检查底部统计。没有历史日志或额度事件时，部分字段会为空。再次使用时只需在安装目录执行 `.\start.ps1`。若系统阻止脚本，先核对文件及来源，遵守本机执行策略。

## 更新、回退和卸载

从 v0.3.0 开始，前往 **设置 → 任意分类底部的关于 → 检查更新 → 立即更新**。手动安装会立即替换增强组件，不重启 Codex，不修改会话文件。稳定版只接收正式版本，测试版也接收 beta、rc 和 alpha 预发布。切回稳定版不强制降级。

**空闲时自动热更新** 默认关闭。先启用启动时自动检查，再开启该开关。仅同一主版本可以自动安装。根据本机可见的会话日志和界面状态判定，近期日志写入、未结束的任务、状态无法读取都会延后安装，连续空闲 15 秒后才开始，切换前再次检查。探测范围包含过去 24 小时活跃的本机会话，无法保证覆盖远程任务。检查更新会访问 GitHub，启用自动安装表示信任该仓库的发布包。

更新仅从本仓库下载，限制大小并核对 SHA-256 和包内版本。在 work/releases 的独立版本目录加载新版，收到就绪信号才更新 work/active.json。启动失败或切换超时会退回上一版。需要恢复随包版本时，先停止脚本，将 work/active.json 改名后重新启动。源码模式同样使用版本目录，保留 Git 工作区。

### 从 v0.2.x 引导或手动恢复

1. 旧发布包还没有内置安装按钮，仅首次迁移需要运行下列脚本。源码安装按下方 Git 流程更新。
2. 保存工作并关闭增强窗口，按 Ctrl+C 停止对应脚本。无需关闭其他 Codex 窗口。
3. 在 PowerShell 执行以下命令。更新器仅接受该仓库的稳定版，校验 SHA-256 和包内版本，保留 work 目录。

```powershell
Set-Location (Join-Path $env:LOCALAPPDATA 'CodexPowerTools')
.\update.ps1
.\start.ps1
```

复制失败时脚本尝试恢复备份。需要手动回退时，停止增强窗口和脚本，将更新输出中的 backup 目录内容复制回安装目录。卸载时关闭增强窗口、停止脚本，确认无需保留独立的登录配置后再删除专用安装目录。保留原来的 Codex 数据目录。

## 设置分类

常规与外观控制增强和字体，动效与侧栏控制动画和账户入口，统计与增强控制底栏指标及事件范围，账号与网络控制账户卡和名称遮罩，系统与维护控制刷新与重置，高级功能提供日志诊断。关于和更新日志在各分类底部共用。

## 上下文与子智能体

悬停上下文圆环，展开消息、系统提示、系统工具、MCP 工具、技能或其他有数据的分类。插件在本机用 o200k_base 对最近一次压缩保留的上下文和后续可见文本分词。带命名空间的插件技能清单归入插件。工具定义按名称拆分，调用与返回归入消息。仅按日志可观察内容估算，无法还原服务端隐藏提示、图片和加密内容的具体开销。估算不足的差额归入其他开销，超出总量时等比校准。总量使用最近一条用量记录。分词器来自 gpt-tokenizer，发布包附带许可。

展开“其他开销”可查看从最近一次压缩起的净差额。每次请求的输入差额按本次输入减上次总量、再减新增可见输入计算。含图片的请求按用户、工具或混合来源分组，首轮单列。输出侧区分日志报告的推理输出与扣除可见输出后的差额。这些是用量变动的归因，不能据此断言图片的计费量或推理的实际驻留量。存在负差时按上游最大余数法校准，确保分项合计与总额一致。缺少输入输出字段时保留未分项提示。

通过只读方式查询本机 state_*.sqlite 的父子索引，并从 sessions 中的会话元数据补充关系。子会话独立展示，主窗口占用不累加子智能体的独立上下文。速度浮窗另列子会话汇总。日志缺失时只展示可用的索引信息。概览按时间范围汇总实际日志，沿用请求 ID 去重。没有子会话时不会显示空列表。可在设置的统计与增强中关闭子智能体统计。

## 数据和限制

- 使用独立的 work/cdp 配置目录和随机本机调试端口。本机其他进程可能通过调试端口控制该窗口。不要转发端口、共享 work、上传带私人内容的预览或日志。停止 Node 后仍需关闭增强窗口才能关闭调试端口。
- 从 CODEX_HOME 或用户目录下的 .codex 读取 sessions 和模型缓存。界面在本机处理统计。刷新价格会访问 OpenAI 开发者文档，检查版本会访问 GitHub。两者都不需要粘贴令牌。
- 速度根据日志时间间隔估算，费用使用模型参考价格，额度推算受窗口和可用历史影响。实际扣费与额度以服务端为准。桌面端更新可能改变 DOM 或启动路径。
- 启动失败时检查 `Get-AppxPackage OpenAI.Codex` 和 `node -v`。出现 CDP unavailable 时先关闭独立窗口并在同一目录重试。请勿将端口暴露到局域网。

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
