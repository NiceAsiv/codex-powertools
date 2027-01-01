# Codex PowerTools

简体中文 · [English](README.en.md)　|　[下载 Windows 安装器](https://github.com/NiceAsiv/codex-powertools/releases/latest) · [使用手册](desktop/README.md) · [更新日志](CHANGELOG.md)

Codex PowerTools 在 Windows 版 Codex 的输入框旁显示当前会话的上下文占用和正文生成速度。打开侧栏的 **PowerTools**，可按时间、项目、模型和来源查看本机用量、缓存命中率与估算费用。

**v0.10.12** 在回复生成时显示估算速度，完成后按本机日志校准。「请求事件」分列显示正文速度和请求吞吐量。关闭用量面板或上下文浮窗后，助手会释放闲置的统计和分词线程。[查看更新日志](CHANGELOG.md#v01012)

适用于 Windows 10 / 11 的 Microsoft Store 版 Codex，部分版本显示为 ChatGPT。项目由社区独立维护，采用 [MIT 许可](LICENSE)。

![左侧为上下文分类及缓存复用，右侧为会话统计及速度曲线](desktop/metrics-zh.png)

*图 1　同一会话中分别打开的两个浮窗。悬停查看，单击固定，按 Esc 收起。本文截图均使用模拟数据。*

## 安装与升级

1. 打开[最新稳定版](https://github.com/NiceAsiv/codex-powertools/releases/latest)，选择文件名以 `-Setup.exe` 结尾的 Windows x64 安装器。无需解压或打开 PowerShell。
2. 双击文件，确认是否在登录 Windows 时启动托盘助手，再点**安装**。安装器只写入当前用户的目录。若助手已在运行，先从托盘退出 PowerTools，再点**重试**。Codex 可以保持打开。
3. 若侧栏还没有 **PowerTools**，在托盘菜单选择「下次退出后重开一次」，保存工作后按 **Ctrl+Q**。助手会重新打开同一个商店版客户端。

<img src="desktop/setup-zh.png" alt="Windows 安装器与登录启动选项" width="484">

安装器目前未签名。请从本仓库的 Releases 下载，按需对照同名 `.sha256` 文件核验。取消登录启动后，可从 `%LOCALAPPDATA%\CodexPowerTools` 双击 `PowerTools.Tray.exe` 手动打开助手。

**升级到 v0.10.12**　此版本更新了 Windows 托盘助手。从 v0.10.11 或更早版本升级，请先从托盘退出 PowerTools，再运行新版安装器。Codex 可以保持打开。后续兼容的界面更新可在「设置 → 系统与维护 → 检查更新」中下载，等会话空闲后应用。自动热更新默认关闭。

<details>
<summary>ZIP 安装与按需启动</summary>

ZIP 同时供热更新程序使用。下载 `-Windows.zip` 和同名 `.sha256` 文件，核对 SHA-256 后完整解压。在解压目录运行以下命令可启用托盘助手。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

仅按需使用时，可在解压目录双击 `install.cmd`。这条路径会调用 Windows PowerShell。启动和卸载步骤见[使用手册](desktop/README.md#安装)。

</details>

## 输入框与浮窗

**底栏速度**带有 ≈ 时，表示根据当前可见正文估算的生成速度。长回复会降低采样频率。回复完成后，PowerTools 按本机日志中的正文 Token 数和时长校准。工具调用期间保留上次有效读数，中断时撤回估算值。估算值不计入历史。可在「请求事件」或速度浮窗的「更多统计」中对照请求吞吐量。

默认配色下，圆环和百分比在 60% 以内保持绿色，随后渐变到 80% 的琥珀色，达到 95% 时变红。可在「设置 → 底栏与浮窗」调整提醒阈值。颜色提醒不会触发上下文压缩。打开会话统计时，速度图标和数字保持同色。

<img src="desktop/context-ramp.png" width="490" alt="深浅主题下，42%、70%、80%、90% 和 98% 对应的上下文颜色">

连续生成时，浮窗会保留上一份完整明细，等新用量和分类匹配后一起更新。展开项与滚动位置保持不变。切换会话或发生压缩时会清除旧明细。

在 **设置 → 底栏与浮窗** 中可分别控制图表、Dubias 快捷入口和底部工具栏。默认只显示图表。关闭图表后仍可查看数值、展开分类。

## 用量概览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-dark.png">
  <img src="desktop/overview.png" alt="本机全部会话的用量概览，包括请求、Token、估算费用、热力图和模型健康时间线">
</picture>

*图 2　概览覆盖所选时间范围内的全部已索引会话。切换对话不会改变统计范围。*

概览默认显示本轮周限额内用量。缺少有效的周额度快照时，显示本周一至今的数据。面板先显示本机缓存，再增量读取变动的日志。同名项目按工作目录区分，同一设备上不同账号的用量仍可能合并。

在「设置 → 用量与费用」中可以分别计入 CLI、子智能体和后台审核。要单看一段对话，在「请求事件」或「错误事件」中选择「当前会话」。明细每页显示 40 条，页数不影响汇总。

### 指标与计算方法

| 指标 | 数据来源与计算方法 | 解释边界 |
| --- | --- | --- |
| 上下文占用 | 使用最近一次记录的上下文用量与窗口容量，按 o200k 估算内容类别 | 分项属于估计值，压缩会改变上下文 |
| 已完成回复的正文速度 | 正文 Token 数除以正文生成秒数。均速按有效回复总 Token 数除以总秒数计算 | 仅使用有独立计时、至少 32 个 Token 且持续至少 0.5 秒的完整正文。无有效样本时显示「—」 |
| 请求吞吐量 | 在「会话统计 → 更多统计」中查看。用请求输出 Token 数除以扣除可识别工具耗时的请求间隔 | 包括推理和工具调用输出，受排队、网络与日志写入延迟影响 |
| 请求与缓存 | 按请求标识去重，按已知输入 Token 加权计算缓存命中率 | 未记录的请求和错误无法补全 |
| 额度与费用 | 额度取自本机快照。费用按模型、服务档位、输入长度、缓存读写和输出量，结合 [OpenAI 公开价格](https://developers.openai.com/api/docs/pricing) 或自定义单价估算 | 缺少单价的请求不计入总额。实际扣费以账单为准 |

### 统计完整性

在「概览」中展开 **统计完整性**，先核对分母，再解读成功率。

- **请求**以去重后的用量记录数为分子，以用量记录数加明确的请求错误数为分母。连续重试、单独的断流和工具失败不计入分母。
- **回合和工具**分别按明确的成功与失败结果统计。取消、拒绝执行、缺少结果的记录不参与计算。没有有效样本时显示「—」。
- **覆盖率**按所选时段与来源计算。可以核对已定价请求、已定价 Token、缓存读取、吞吐量和首字计时。文件检查覆盖整个本机索引。额度快照过期或用量记录不全时暂停推算。

![统计完整性展开后的样本数、用量覆盖和本机索引检查](desktop/integrity-zh.png)

*图 3　示例中有 681 条用量记录和 1 次请求错误。请求成功率估计为 681 / 682，另有 3 次重试。*

### 错误事件

「自动归组」按会话和模型合并相邻间隔不超过 3 分钟的同类事件。命令失败还需退出码一致。连接中断和自动重试可以出现在同一组，新的用量记录会分隔重试序列。

![错误事件中展开一次连接中断和两次自动重试](desktop/errors-zh.png)

*图 4　一次断流后发生两次重试。「随后有用量记录」表示 3 分钟内观察到同一会话和模型的新用量，无法确认原请求是否恢复。*

展开分组可查看最近 10 条记录，切换到「明细」可逐条查看。若某轮明确失败、日志却没有对应的请求错误，可筛选「仅回合失败」。同一回合可匹配的请求错误与失败终态只显示一次。

### 费用估算

在「价格」页可按速度和上下文长度查价。切换档位只改变表格。估算优先使用请求记录的服务档位，缺失时参考同一模型的会话设置，两者都没有时按标准档计算。在「请求事件」中悬停费用可查看档位来源和缓存用量。

普通输入量为总输入量扣除缓存读取和写入后的余额。[提示词缓存](https://developers.openai.com/api/docs/guides/prompt-caching) 的 30 分钟和 12 小时写入分别计价。只有写入总量时，默认按 30 分钟估算，可在「设置 → 用量与费用 → 缓存写入时长」改为 12 小时或跳过该请求。

自定义单价按速度档位分别保存。切换档位时，未保存的修改留在当前窗口，保存后才参与费用估算。

<details>
<summary>查看窄窗口、时间筛选、请求明细、额度和单价示例</summary>

![紧凑输入框](desktop/composer-420.png)
![常规输入框](desktop/composer-736.png)

![时间筛选](desktop/picker-dark.png)
![按来源筛选请求](desktop/events-preview.png)
![概览中的额度与人民币估算](desktop/quota-overview.png)
![模型价格](desktop/price-preview.png)

</details>

## Dubias 模型指纹检测

打开 **设置 → 模型检测 → Dubias**。启用「Dubias 快捷入口」后，也可从上下文浮窗进入。面板先显示当前会话最近生效的模型、推理强度和服务档位。仅支持可核实 OpenAI 配置的本机会话，需要 Codex 已使用 ChatGPT 登录。

点击 **开始检测** 后，助手使用本机 Codex CLI 在临时目录中依次提交三道独立数字题。**三次临时请求会消耗账号额度**。可随时停止，已提交的请求仍可能计费。打开面板、切换语言和查看历史用量均不会触发检测。

![Dubias 检测设置与候选模型排名](desktop/detection-zh.png)

*图 5　模拟样本的候选排名。Reference A–C 是演示标签。*

检测调用 [lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) 在本机将新样本与参考库比较，报告有效样本数、参考库日期、得分和相对权重。结果依赖参考库覆盖、采样波动及生成参数。相对权重只在当前候选集合内有意义，不能据此认定历史回复所用的模型。

## 设置与启动选项

在设置页按 **Ctrl+F** 搜索名称、说明和下拉选项。「已修改」列出与默认值不同的设置，可逐项恢复。常用功能见[设置对照表](desktop/PORTS.md)。

![六组设置、搜索和底栏指标预览](desktop/settings-preview.png)

「设置 → 常规与外观 → 语言」默认跟随 Codex。中文环境显示简体中文，其余环境显示英文。可以手动指定语言，面板、浮窗和托盘共用选择。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/tray-dark.png">
  <img src="desktop/tray-light.png" width="288" alt="已连接时的托盘菜单">
</picture>

首次安装时可勾选「登录 Windows 时打开 Codex 并加载 PowerTools」。登录时助手只尝试打开一次。已有可连接的客户端时直接复用，普通窗口默认保持打开。升级保留原有的登录偏好。

点 × 后，若 Codex 仍在后台，点任务栏原图标即可返回。按 **Ctrl+Q** 完全退出后，原图标会打开普通窗口。要直接加载 PowerTools，请在客户端未运行、自动连接已开启时双击助手托盘图标。已运行时双击只显示窗口。

> 「自动重开并连接」会尝试让空闲的新窗口退出再重开，期间可能闪屏。若要避免自动重开，选择「保留普通窗口」并保持高级强制退出选项关闭。

## 数据与网络

启用「自动重开并连接」并保持强制退出关闭时，助手会在新进程的本机启动日志中确认主界面就绪，再检查焦点与会话。45 秒内未能确认时会保留窗口。可以在托盘选择「下次退出后重开一次」，再手动按 **Ctrl+Q**。

- 统计读取 `CODEX_HOME/sessions` 中的普通和 Zstandard 压缩日志。首次在后台建立索引，后续只处理变动的文件。索引位于 `%LOCALAPPDATA%\CodexPowerTools\cache`，不保存对话正文、原始报错或密钥。
- 重试与断流另从 `CODEX_HOME/logs_2.sqlite` 只读查询事件元数据，覆盖范围取决于客户端日志保留期。
- 价格刷新和版本检查分别访问 OpenAI 公开文档与本仓库的 GitHub Releases。Dubias 按需从 `lm.ikale.io` 或 `cdn.jsdmirror.com` 获取参考数据。临时会话采用只读沙盒，检测题不附带当前对话和项目文件。
- 增强模式使用本机回环调试端口。其他本机进程可能访问该端口，请仅在可信设备上启用。完全退出客户端后端口关闭。

## 从源码构建

使用 Node.js 22.14 或更高版本。在仓库根目录运行以下命令。

```powershell
npm ci
npm run build
npm run build:desktop
powershell.exe -NoProfile -File .\desktop\dist\install.ps1 -EnableTray
```

运行 `npm run test:desktop` 验证统计逻辑、语言切换和不同缩放比例下的布局，浏览器测试需要 Chrome。检测测试使用真实题目生成器、模拟 CLI 和评分结果，不发送模型请求。`.\scripts\package.ps1` 在 `dist` 生成 Windows 安装器、热更新 ZIP、两份 SHA-256 校验文件和版本说明。

运行 `npm run docs:desktop` 可在离线 Chrome 中用模拟数据重新生成概览、统计完整性、事件、价格、设置和指标浮窗截图。

### 发布 Windows 版本

在已推送的提交上创建并推送新标签，例如 `git tag v0.10.12`、`git push origin v0.10.12`。标签决定安装包、托盘和界面的版本。可提前在 `CHANGELOG.md` 中添加同名小节，缺省时由 GitHub 生成发布说明。

[构建工作流](https://github.com/NiceAsiv/codex-powertools/actions/workflows/release.yml)通过测试并校验下载的构建产物后发布。以 `-rc.1` 等结尾的标签创建预发布版。使用 `vX.Y.Z-dry-run.N` 可演练打包和校验，跳过发布。手动运行和推送 `main` 只构建测试。首次在 fork 使用时，请先在 Actions 页启用工作流。

## 来源与许可

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用上下文分类与 Dubias 检测逻辑。界面设计参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，Windows 启动策略参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。界面使用 Phosphor Icons、Inter 和 Noto Sans SC。参见[第三方许可](desktop/licenses)和安装包内的 `licenses` 目录。
