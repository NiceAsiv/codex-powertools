<div align="center">
  <h1>Codex PowerTools</h1>
  <p>在模型旁看上下文和生成速度，在侧栏查每个项目的用量。</p>
  <p><strong><a href="https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.7/Codex-PowerTools-v0.10.7-Windows.zip">下载 Windows 安装包</a></strong>　·　<a href="https://github.com/NiceAsiv/codex-powertools/releases/tag/v0.10.7">v0.10.7 更新说明</a>　·　<a href="#安装">安装与升级</a>　·　<a href="desktop/README.md">使用手册</a></p>
  <p>Windows 10 / 11 · 商店版 Codex / ChatGPT · MIT</p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-dark.png">
  <img src="desktop/overview.png" alt="用量概览。所选时段内的主会话、项目、请求次数、Token、估算费用和热力图">
</picture>

## 对话里

![输入框里的上下文圆环与生成速度](desktop/composer-736.png)

- **上下文**　悬停在百分比上，查看当前对话还剩多少空间、各类内容占用多少 Token。
- **生成速度**　悬停在速度上，查看近期速度和缓存命中率。单击固定明细，按 Esc 收起。
- **对话目录**　从明细卡片跳回某次提问或已加载的回答标题。也可以复制会话 ID 和 `codex resume` 命令。

窗口变窄时先收起速度单位。放不下两组数字时，读数会移到下一行，给发送按钮留出位置。

<img src="desktop/composer-420.png" alt="窄窗口里的两行布局" width="420">

## 用量与设置

点侧栏的 **PowerTools** 打开概览。默认汇总本轮周限额内的本机全部会话，切换聊天不会改变统计范围。点项目名或用量来源可以直接查请求。要单看正在聊的对话，在「请求事件」或「错误事件」里选「当前会话」。

| 在哪里 | 可以做什么 |
| --- | --- |
| 概览 | 换时间范围，看模型和项目分布，点「缓存异常」排查命中率骤降 |
| 请求事件、错误事件 | 按模型、会话和来源筛选，查看时间、速度、Token 和错误类别 |
| 额度 | 查看本地记录的剩余比例和重置时间 |
| 价格 | 更新 [OpenAI 标准价](https://developers.openai.com/api/docs/pricing)，或给未公布单价的模型单独定价 |
| 设置 → 统计与增强 | 分别计入 CLI、子智能体和后台审核，选择币种、隐藏项目名、在概览显示额度 |

<details>
<summary>查看时间筛选、请求明细和价格表</summary>

![时间范围与自定义日期](desktop/picker-dark.png)

![按来源查看子智能体的请求](desktop/events-preview.png)

![按百万 Token 查看各模型的输入、输出和缓存单价](desktop/price-preview.png)

</details>

**统计与增强** 里可以只保留图标，也能开启每轮底栏统计。单次请求先按输入长度选价，整轮可计价时才显示估算费用。自定义价格以美元保存，填入参考汇率后可以用人民币显示。

![统计与增强中的来源开关和概览偏好](desktop/settings-preview.png)

<details>
<summary>查看剩余额度和人民币费用示例</summary>

![概览顶部的周限额、5 小时限额和人民币估算](desktop/quota-overview.png)

</details>

截图均使用示例数据。[全部设置](desktop/PORTS.md) · [查看深色概览](desktop/overview-dark.png)

## 安装

1. 下载 [Codex-PowerTools-v0.10.7-Windows.zip](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.7/Codex-PowerTools-v0.10.7-Windows.zip) 并完整解压。需要校验时，将 `Get-FileHash` 的结果与 [SHA-256 校验文件](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.7/Codex-PowerTools-v0.10.7-Windows.zip.sha256) 对照。
2. 在解压目录打开 PowerShell，运行下方命令安装托盘助手。安装器优先使用客户端自带的 Node.js。
3. 在托盘菜单选「下次退出后重开一次」，保存工作后按 **Ctrl+Q**。重开后从侧栏进入 **PowerTools**。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

**升级**　已启用托盘的用户可以在新版解压目录运行 `install.cmd`。助手会重新连接已加载 PowerTools 的窗口，保留偏好和本地用量缓存。

**按需启动**　首次安装只运行 `install.cmd`，不新增登录助手。完全退出客户端后，在 PowerShell 中运行以下命令。

```powershell
powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1"
```

### 从原图标打开

点 × 关窗后，只要客户端还在后台，就可以直接从任务栏原图标返回。托盘的「登录时启动 ChatGPT」会在登录 Windows 时打开一次商店版。

按 Ctrl+Q 完全退出后，想从原图标自动加载，可以开启「冷启动自动接管」。它默认关闭。助手会等待会话空闲，忽略后台初始化记录。普通窗口可能短暂消失再重开。若窗口重新显示，助手会先停下，等空闲再试。

**请先保存工作。** 开启自动接管后，正常退出超时可能导致已隐藏的进程被强制结束，未保存的内容可能丢失。托盘里可选「本次不接管」。[接管条件](desktop/README.md#冷启动自动接管) · [登录冲突处理](desktop/README.md#登录时启动)

<p><img src="desktop/tray-light.png" width="300" alt="等待退出时的托盘菜单">　<img src="desktop/tray-dark.png" width="300" alt="已连接时的托盘菜单"></p>

## 数据说明

统计面板先显示本机缓存，再在后台增量读取日志。最多显示最近 60,000 条事件。不同账号的本机记录可能合并。上下文分类、生成速度和费用均为估算值，实际扣费以账单为准。

增强模式会开启本机调试端口，其他本机进程也可能访问。请仅在可信电脑上使用。[数据来源、启动排查与卸载](desktop/README.md)

## 从源码构建

需要 Node.js 22.14 或以上。在仓库根目录运行以下命令。

```powershell
npm ci
npm run build
npm run build:desktop
```

桌面版位于 `desktop/dist`。运行 `npm run test:desktop` 进行离线界面测试，需要 Chrome。运行 `.\scripts\package.ps1` 生成发布用的 Windows ZIP 和校验文件。

## 致谢

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用了上下文分类、进度圆环与 Windows 运行环境检测。对话框交互参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，启动逻辑参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。

界面使用 Phosphor Icons、Inter 和 Noto Sans SC。[第三方授权](desktop/licenses) · [MIT](LICENSE)
