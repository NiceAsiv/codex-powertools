# Codex PowerTools

简体中文 · [English](README.en.md)　|　[Windows 发布版](https://github.com/NiceAsiv/codex-powertools/releases/latest) · [使用手册](desktop/README.md) · [更新记录](CHANGELOG.md)

Codex PowerTools 是面向 Windows 版 Codex 的开源测量工具。它从本机会话日志重建请求序列，在对话输入框显示上下文占用与生成速度，在侧栏按时段、项目和模型汇总用量。可选的 Dubias 检测通过独立采样比较模型的响应特征。

支持 Windows 10 / 11 上的 Microsoft Store 版 Codex（部分版本显示为 ChatGPT）。项目采用 [MIT 许可](LICENSE)，由社区独立维护。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-dark.png">
  <img src="desktop/overview.png" alt="本机全部会话的用量概览，包括请求、Token、估算费用、热力图和模型健康时间线">
</picture>

*图 1　所选时间范围内的本机用量。文中界面均使用示例数据。*

## 安装与升级

从 [GitHub Releases](https://github.com/NiceAsiv/codex-powertools/releases/latest) 下载 Windows ZIP 和同名 `.sha256` 文件。核对 SHA-256 后完整解压，在解压目录打开 PowerShell，运行以下命令安装并启用托盘助手。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

如果已有普通窗口，选择托盘中的「下次退出后重开一次」，保存工作后按 **Ctrl+Q**。助手重新打开同一个商店版客户端，左侧导航会出现 **PowerTools**。按需启动、故障排查和卸载见[使用手册](desktop/README.md#安装)。

- 本文档对应**主分支**。v0.10.8 加入应用内更新，v0.10.9 加入模型检测、双语界面和精简托盘。发布包的功能以对应版本的更新记录为准。要使用尚未发布的改动，请[从源码构建](#从源码构建)。
- 在「设置 → 系统与维护」点击**检查更新**，即可查询本仓库的稳定版。兼容的面板与统计模块可在空闲时热更新。涉及原生托盘和启动程序的变化需要重新安装。v0.10.7 及更早版本需手动升级。

## 观测指标与统计口径

![输入框旁的上下文占用与生成速度](desktop/composer-736.png)

*图 2　输入框读数。悬停查看明细，单击固定，按 Esc 收起。*

| 指标 | 数据来源与计算方法 | 解释边界 |
| --- | --- | --- |
| 上下文占用 | 使用最近一次记录的上下文用量与窗口容量，按 o200k 估算内容类别 | 分项属于估计值，压缩会改变上下文 |
| 生成速度 | 根据输出 Token 与相邻请求的时间间隔估计，扣除可识别的工具耗时 | 仍受排队、网络与日志写入延迟影响 |
| 请求与缓存 | 按请求标识去重，按已知输入 Token 加权计算缓存命中率 | 未记录的请求和错误无法补全 |
| 额度与费用 | 额度取自本机快照。费用按模型、输入长度、缓存和输出量，结合 [OpenAI 公开价格](https://developers.openai.com/api/docs/pricing) 或自定义单价估算 | 缺少单价的请求不计入总额。实际扣费以账单为准 |

**概览** 默认汇总本轮周限额内的全部本机会话，切换对话不会改变范围。在「请求事件」或「错误事件」中可以筛选当前会话。CLI、子智能体和后台审核可分别纳入统计。面板先显示缓存，再增量读取日志，最多展示最近 60,000 条事件。同名项目及本机不同账号的记录可能合并。

<details>
<summary>查看筛选、请求明细、额度和单价示例</summary>

![时间筛选](desktop/picker-dark.png)
![按来源筛选请求](desktop/events-preview.png)
![概览中的额度与人民币估算](desktop/quota-overview.png)
![模型价格](desktop/price-preview.png)

</details>

## Dubias 模型指纹检测

打开 **设置 → 统计与增强 → Dubias**，也可单击上下文明细中的「模型指纹检测」。面板先显示当前会话最近生效的模型、推理强度和服务档位。仅支持可核实 OpenAI 配置的本机会话，需要 Codex 已使用 ChatGPT 登录。

点击 **开始检测** 后，助手使用本机 Codex CLI 在临时目录中依次提交三道独立数字题。**三次临时请求会消耗账号额度**。可随时停止，已提交的请求仍可能计费。打开面板、切换语言和查看历史用量均不会触发检测。

![Dubias 检测设置与候选模型排名](desktop/detection-zh.png)

*图 3　模拟样本的候选排名。Reference A–C 是演示标签。*

检测调用 [lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) 在本机将新样本与参考库比较，报告有效样本数、参考库日期、得分和相对权重。结果依赖参考库覆盖、采样波动及生成参数。相对权重只在当前候选集合内有意义，不能据此认定历史回复所用的模型。

## 语言与启动选项

「设置 → 常规与外观 → 语言」默认跟随 Codex。中文环境显示简体中文，其余环境显示英文。可以手动指定语言，面板、浮窗和托盘共用选择。

<p><img src="desktop/tray-dark.png" width="288" alt="已连接时的托盘主菜单">　<img src="desktop/tray-light.png" width="288" alt="等待手动退出时的托盘主菜单"></p>

「自动连接」控制后续连接。暂停后保留当前窗口及各项偏好。「启动选项」集中管理原图标接管、登录启动和登录冲突。助手保留系统原有的任务栏图标。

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
