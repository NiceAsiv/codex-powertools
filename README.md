<div align="center">
  <h1>Codex PowerTools</h1>
  <p>在模型名旁边看上下文和生成速度，点左侧 PowerTools 看整段对话的用量。</p>
  <p>v0.8.3 · Windows 10 / 11 · 商店版 Codex · MIT</p>
  <p><a href="#安装">安装</a> · <a href="desktop/README.md">使用与卸载</a> · <a href="https://github.com/citizenll/codex-powertools">上游项目</a></p>
</div>

![PowerTools 用量概览，示例会话](desktop/overview.png)

## 对话里

![输入框示例，模型、上下文、速度和发送按钮](desktop/composer-736.png)

输入框变窄时，先收起速度单位。放不下两组数字时，读数会移到输入框内的下一行。

<img src="desktop/composer-420.png" alt="窄窗口里的两行布局" width="420">

**上下文**　把鼠标移到百分比上，看消息、系统提示、工具分别占了多少，还有多少空间可用。

**生成速度**　把鼠标移到 tok/s 上，看最近几次请求的速度和缓存命中率。点一下固定卡片，按 Esc 收起。

**侧栏**　从 PowerTools 打开用量概览。只想看上下文，可以在「显示设置」里关掉生成速度。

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

希望继续用原来的 Codex 图标，可以启用托盘助手。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray -ReopenAfterExit
```

装好后，在 Codex 里按 **Ctrl+Q** 完全退出一次，等它自己重开。以后从开始菜单搜索 **Codex PowerTools** 就能直接打开增强版，可以把该入口固定到任务栏。

原来的 Codex 图标仍可用。助手会尝试把新开的普通窗口切换到增强模式。遇到新输入时，保留窗口，等你主动退出后重开一次。点托盘图标可查看状态或取消本次重开。

<p><img src="desktop/tray-light.png" width="300" alt="等待主动退出的托盘面板">　<img src="desktop/tray-dark.png" width="300" alt="已连接时的托盘面板"></p>

如果不需要随登录启动，首次安装运行 `install.cmd`，通过桌面的 **Codex PowerTools** 打开。

## 数据说明

用量随本地会话日志更新。分类和速度为估算值。增强模式会为 Codex 开启随机本机调试端口，其他本机进程也可能访问。仅在可信电脑上使用。[查看启动状态、数据来源与卸载步骤](desktop/README.md)

## 致谢

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用了上下文分类、进度圆环与 Windows 运行环境检测。对话框交互参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，启动逻辑参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。

界面使用 Phosphor Icons、Inter 和 Noto Sans SC。[第三方授权](desktop/licenses) · [MIT](LICENSE)
