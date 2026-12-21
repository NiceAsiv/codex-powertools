# Codex PowerTools

简体中文 · [English](README.en.md)　|　[下载 v0.10.9 · Windows ZIP](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.9/Codex-PowerTools-v0.10.9-Windows.zip) · [SHA-256](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.9/Codex-PowerTools-v0.10.9-Windows.zip.sha256) · [发布说明](https://github.com/NiceAsiv/codex-powertools/releases/tag/v0.10.9) · [使用手册](desktop/README.md)

Codex PowerTools 在 Windows 版 Codex 的输入框旁显示当前对话的上下文占用和生成速度。点开侧栏的 **PowerTools**，可以按时间、项目和模型查看本机全部会话的用量、缓存命中率与估算费用。

适用于 Windows 10 / 11 的 Microsoft Store 版 Codex，部分版本显示为 ChatGPT。项目由社区独立维护，采用 [MIT 许可](LICENSE)。

![左侧为上下文分类及缓存复用，右侧为会话统计及最近 14 次请求的速度曲线](desktop/metrics-zh.png)

*图 1　同一会话中分别打开的两个浮窗。悬停查看，单击固定，按 Esc 收起。本文截图均使用模拟数据。*

## 安装与升级

1. 下载上方的 Windows ZIP 和同名 `.sha256` 文件。在 PowerShell 中运行 `Get-FileHash .\Codex-PowerTools-v0.10.9-Windows.zip -Algorithm SHA256`，与校验文件中的第一列比对。
2. 一致后完整解压。在解压目录打开 PowerShell，运行下面的命令安装并启用托盘助手。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

3. 如果已有普通窗口，选择托盘中的「下次退出后重开一次」，保存工作后按 **Ctrl+Q**。助手会重新打开同一个商店版客户端，左侧导航中会出现 **PowerTools**。按需启动与卸载见[使用手册](desktop/README.md#安装)。

**从 v0.10.7 或更早版本升级**时，请手动安装一次 v0.10.9。此后可在「设置 → 系统与维护」检查更新。兼容的界面和统计模块支持空闲热更新，默认关闭。托盘或启动程序有变化时，需重新运行安装程序。

## 输入框与浮窗

默认配色下，圆环和百分比在 60% 以内保持绿色，随后渐变到 80% 的琥珀色，达到 95% 时变红。可在「设置 → 统计与增强」调整提醒阈值。颜色提醒不会触发上下文压缩。打开会话统计时，速度图标和数字保持同色。

<img src="desktop/context-ramp.png" width="490" alt="深浅主题下，42%、70%、80%、90% 和 98% 对应的上下文颜色">

连续生成时，浮窗会保留上一份完整明细，等新用量和分类匹配后一起更新。展开项与滚动位置保持不变。切换会话或发生压缩时会清除旧明细。

在 **设置 → 统计与增强 → 指标浮窗** 中可分别控制图表、Dubias 快捷入口和底部工具栏。默认只显示图表。关闭图表后仍可查看数值、展开分类。

## 观测指标与统计口径

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-dark.png">
  <img src="desktop/overview.png" alt="本机全部会话的用量概览，包括请求、Token、估算费用、热力图和模型健康时间线">
</picture>

*图 2　概览按所选时段汇总本机全部会话。切换对话不会改变统计范围。*

| 指标 | 数据来源与计算方法 | 解释边界 |
| --- | --- | --- |
| 上下文占用 | 使用最近一次记录的上下文用量与窗口容量，按 o200k 估算内容类别 | 分项属于估计值，压缩会改变上下文 |
| 生成速度 | 根据输出 Token 与相邻请求的时间间隔估计，扣除可识别的工具耗时 | 仍受排队、网络与日志写入延迟影响 |
| 请求与缓存 | 按请求标识去重，按已知输入 Token 加权计算缓存命中率 | 未记录的请求和错误无法补全 |
| 额度与费用 | 额度取自本机快照。费用按模型、服务档位、输入长度、缓存读写和输出量，结合 [OpenAI 公开价格](https://developers.openai.com/api/docs/pricing) 或自定义单价估算 | 缺少单价的请求不计入总额。实际扣费以账单为准 |

**概览** 默认采用当前周限额周期，缺少有效周额度时显示本周一至今的数据。在「请求事件」或「错误事件」中可以筛选当前会话。CLI、子智能体和后台审核可分别纳入统计。面板先显示缓存，再增量读取日志，最多展示最近 60,000 条事件。同名项目及本机不同账号的记录可能合并。

**价格** 可按速度和上下文长度查价。切换档位只改变表格。估算优先使用请求记录的服务档位，缺失时参考同一模型的会话设置，两者都没有时按标准档计算。在「请求事件」中悬停费用可查看档位来源和缓存用量。

普通输入量为总输入量扣除缓存读取和写入后的余额。[提示词缓存](https://developers.openai.com/api/docs/guides/prompt-caching) 的 30 分钟和 12 小时写入分别计价。只有写入总量时，默认按 30 分钟估算，可在「设置 → 统计与增强 → 缓存写入时长」改为 12 小时或跳过该请求。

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

打开 **设置 → 统计与增强 → Dubias**。启用「Dubias 快捷入口」后，也可从上下文浮窗进入。面板先显示当前会话最近生效的模型、推理强度和服务档位。仅支持可核实 OpenAI 配置的本机会话，需要 Codex 已使用 ChatGPT 登录。

点击 **开始检测** 后，助手使用本机 Codex CLI 在临时目录中依次提交三道独立数字题。**三次临时请求会消耗账号额度**。可随时停止，已提交的请求仍可能计费。打开面板、切换语言和查看历史用量均不会触发检测。

![Dubias 检测设置与候选模型排名](desktop/detection-zh.png)

*图 3　模拟样本的候选排名。Reference A–C 是演示标签。*

检测调用 [lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) 在本机将新样本与参考库比较，报告有效样本数、参考库日期、得分和相对权重。结果依赖参考库覆盖、采样波动及生成参数。相对权重只在当前候选集合内有意义，不能据此认定历史回复所用的模型。

## 语言与启动选项

「设置 → 常规与外观 → 语言」默认跟随 Codex。中文环境显示简体中文，其余环境显示英文。可以手动指定语言，面板、浮窗和托盘共用选择。

<p><img src="desktop/tray-dark.png" width="288" alt="已连接时的托盘主菜单">　<img src="desktop/tray-light.png" width="288" alt="等待手动退出时的托盘主菜单"></p>

「自动连接」控制后续连接。暂停后保留当前窗口及各项偏好。从任务栏打开 Codex 时，启用「启动选项 → 启动时自动重连」即可。登录时启动和冲突处理按需启用。[各项的适用场景](desktop/README.md#如何选择启动选项)

> 可选的冷启动接管会等待会话空闲，然后尝试关闭并重新打开普通窗口。正常退出超时后，符合条件的隐藏进程可能被强制结束。请先保存工作，详见[接管条件](desktop/README.md#冷启动自动接管)。

## 数据与网络

- 统计读取 `CODEX_HOME/sessions`，本地索引位于 `%LOCALAPPDATA%\CodexPowerTools\cache`。索引保留统计字段和读取位置，不保存对话正文或密钥。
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

运行 `npm run test:desktop` 验证统计逻辑、语言切换和不同缩放比例下的布局，浏览器测试需要 Chrome。检测测试使用真实题目生成器、模拟 CLI 和评分结果，不发送模型请求。`.\scripts\package.ps1` 在 `dist` 生成安装包、校验值和版本说明。

## 来源与许可

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用上下文分类与 Dubias 检测逻辑。界面设计参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，Windows 启动策略参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。界面使用 Phosphor Icons、Inter 和 Noto Sans SC。参见[第三方许可](desktop/licenses)和安装包内的 `licenses` 目录。
