<div align="center">
  <h1>Codex PowerTools</h1>
  <p>在模型名旁边看上下文和生成速度，点左侧 PowerTools 看整段对话的用量。</p>
  <p>v0.8.0 · Windows 10 / 11 · 商店版 Codex · MIT</p>
  <p><a href="#安装">安装</a> · <a href="desktop/README.md">使用与卸载</a> · <a href="https://github.com/citizenll/codex-powertools">上游项目</a></p>
</div>

![PowerTools 用量概览，示例会话](desktop/overview.png)

## 对话里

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

安装后照常工作。等你完全退出这次打开的 Codex，助手会自动重开一次。以后助手随 Windows 登录启动，只对新开的普通窗口请求一次正常关闭，退出成功才重开。多开、取消退出或留在托盘时会跳过。

如果不需要随登录启动，首次安装运行 `install.cmd`，通过桌面的 **Codex PowerTools** 打开。

## 数据说明

用量随本地会话日志更新。分类和速度为估算值。增强模式会为 Codex 开启随机本机调试端口，其他本机进程也可能访问。仅在可信电脑上使用。[查看启动状态、数据来源与卸载步骤](desktop/README.md)

## 致谢

本项目基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1，沿用了上下文分类、进度圆环与 Windows 运行环境检测。对话框交互参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)，启动逻辑参考 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus)。

界面使用 Phosphor Icons、Inter 和 Noto Sans SC。[第三方授权](desktop/licenses) · [MIT](LICENSE)
