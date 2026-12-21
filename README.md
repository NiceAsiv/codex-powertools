<div align="center">
  <h1>Codex PowerTools</h1>
  <p>模型名旁边看上下文和速度，侧栏里查用量、额度和请求明细。</p>
  <p>v0.10.5 · Windows 10 / 11 · 商店版 Codex · MIT</p>
  <p><a href="#安装">安装</a> · <a href="desktop/README.md">使用与卸载</a> · <a href="https://github.com/citizenll/codex-powertools">上游项目</a></p>
</div>

![PowerTools 用量概览，示例会话](desktop/overview.png)

## 对话里

![输入框示例，模型、上下文、速度和发送按钮](desktop/composer-736.png)

输入框变窄时，先收起速度单位。放不下两组数字时，读数会移到输入框内的下一行。

<img src="desktop/composer-420.png" alt="窄窗口里的两行布局" width="420">

**上下文**　把鼠标移到百分比上，看消息、系统提示、工具分别占了多少，还有多少空间可用。

**生成速度**　把鼠标移到 tok/s 上，看最近几次请求的速度和缓存命中率。点一下固定卡片，按 Esc 收起。

**对话目录**　点一下圆环，在卡片底部打开目录。输入关键词，回到某次提问或已加载的回答标题。旁边可以复制会话 ID 和 `codex resume` 命令。

## 用量与设置

从侧栏打开 **PowerTools**。在概览里选时间，按模型和项目查看用量。点项目名可以查看它的请求。要看刚才那段对话，点「当前会话」。

**缓存** 在概览里看复用输入约省了多少钱。点「缓存异常」查看短时间内命中率明显下降的请求。

**额度** 显示 Codex 上次返回的剩余比例和重置时间。**价格** 从 [OpenAI 官方价格表](https://developers.openai.com/api/docs/pricing) 更新。未公布单价的模型显示「—」，也可以自己填。费用按标准 API 单价估算。

![深色时间菜单](desktop/picker-dark.png)

**设置** 可以搜索。想让输入框更简洁，可以只留圆环，或选「仅图标」。用户气泡、工作流光、额度光环、每轮用时和底栏统计默认关闭。

[设置清单与迁移说明](desktop/PORTS.md) · [查看深色预览](desktop/overview-dark.png)

![PowerTools 设置，使用示例数据](desktop/settings-preview.png)

<details>
<summary>展开查看深色界面</summary>

![深色界面，示例会话](desktop/overview-dark.png)

</details>

## 安装

本分支的 Windows 版在 `desktop/`。从源码构建需要 Node.js 22.14 或以上，在仓库根目录运行以下命令。

```powershell
npm ci
npm run build
npm run build:desktop
cd desktop\dist
```

要让助手在登录 Windows 时启动一次商店版，在安装目录运行以下命令。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray -LaunchAtLogin
```

**平时关窗**　点右上角的 ×，再从任务栏的白色 ChatGPT 图标返回。只要进程还在，PowerTools 就会接回侧栏。升级也不用退出。

**完全退出**　想按 Ctrl+Q 退出后继续用原图标，开启托盘里的「冷启动自动接管」，或安装时加 `-TakeOverNewWindows`。助手会等你下次打开 ChatGPT，普通窗口可能短暂消失再重开。关闭请求超时后，助手可能强制结束刚隐藏的进程，未保存的内容可能丢失。[查看条件](desktop/README.md#冷启动自动接管)。不开启时，可以从托盘点「打开 Codex」。

**会话还在写入**　托盘会显示「等待 Codex 会话空闲」。最后一次写入过去 20 秒后，助手自动复查原窗口。其他程序里的键盘和鼠标操作不影响接管。

**两个登录项同时启动**　默认保留先打开的普通窗口。托盘里另有「登录冲突时允许强退」，仅用于登录时刚启动的单个普通实例，超时结束进程可能丢失未保存内容。[查看触发条件](desktop/README.md#登录时启动)

<p><img src="desktop/tray-light.png" width="300" alt="等待主动退出的托盘面板">　<img src="desktop/tray-dark.png" width="300" alt="已连接时的托盘面板"></p>

如果不需要随登录启动，首次安装运行 `install.cmd`，完全退出客户端后在安装目录运行 `start.ps1`。

## 数据说明

输入框读数随当前会话日志更新。统计面板先显示本机缓存，再在后台读取日志增量。上下文分类、速度和费用均为估算值。增强模式会为 Codex 开启随机本机调试端口，其他本机进程也可能访问。仅在可信电脑上使用。[查看启动状态、数据来源与卸载步骤](desktop/README.md)

## 致谢

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用了上下文分类、进度圆环与 Windows 运行环境检测。对话框交互参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，启动逻辑参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。

界面使用 Phosphor Icons、Inter 和 Noto Sans SC。[第三方授权](desktop/licenses) · [MIT](LICENSE)
