# Codex PowerTools

Windows 商店版 Codex · v0.8.3 · MIT

输入框里，模型名旁边的圆环显示当前对话用了多少上下文。把鼠标移到百分比上看明细，移到速度上看最近的请求。单击可以固定，按 Esc 收起。窄窗口里会先省略速度单位，再把两组数字放到单独一行。

从左侧 **PowerTools** 打开用量概览。在 **显示设置** 里可以分别关掉上下文或速度。没加载本地会话时，侧栏仍然可用。

## 安装

解压安装包，打开所在目录。选择一种启动方式即可。

- **跟随 Codex 启动**。在此目录打开 PowerShell，运行下面的命令。它在当前用户的 Windows 启动文件夹添加一个托盘助手。安装时已打开的普通窗口会等你自行完全退出，再自动打开一次。右键托盘图标可以取消这次重开。

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray -ReopenAfterExit
```

- **手动启动**。首次安装时运行 `install.cmd`，使用桌面上的 **Codex PowerTools**。已经开启托盘的用户更新时会保留原选择。

在 Windows 开始菜单搜索 **Codex PowerTools**，可以直接启动增强版，也可以把它固定到任务栏。使用 uTools 时选择同名的开始菜单项。如果打开的是原版 Codex，助手只对刚启动的单个普通窗口请求一次正常关闭。点窗口右上角的叉可能只会隐藏到托盘。需要完整退出时，在 Codex 里按 **Ctrl+Q** 或点菜单里的退出。

**可选的超时处理**　点击托盘图标，打开「关闭超时后强制退出」。也可以在上面的安装命令末尾追加 `-ForceOnTimeout`。首次安装默认关闭。正常关闭超过 7.5 秒后，助手复核进程、启动时间和窗口，满足条件才结束这个新进程一次。**未保存内容可能丢失。** 已在运行的旧窗口、多开、弹窗、启动参数不同或检测到新输入时会跳过强退。移动鼠标也可能被 Windows 记作新输入，此时助手等待你主动退出，再自动重开一次。可在托盘面板取消。

## 自动加载状态

启动器会核对 Windows 用户目录和商店版缓存中的 `Codex\web\Codex\DevToolsActivePort`，同时兼容旧版 `Codex\DevToolsActivePort`。只有本机监听进程和浏览器标识都符合当前客户端才会连接。重启助手可以接回已经带参数的 Codex，无需重开对话。

托盘提示 **等待 Codex 退出** 时可以继续工作。退出后等它自动重开，不用再点任务栏。显示 **已连接 Codex** 后，在左侧插件附近就能看到入口。若重开后没有出现，运行下面的命令检查安装版本、窗口和托盘状态。`LastLaunch` 会保留最近一次切换的时间和结果。

```powershell
powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1" -Check
```

`plain` 表示普通启动，`enhanced` 表示已带本机调试参数。`waiting-for-sidebar` 表示正在等客户端渲染导航，`sidebar-ready` 表示已挂载。客户端更新可能改变界面结构。

## 本地数据

- 用量来自当前本地会话的日志，随日志写入更新。上下文总量采用客户端记录，分类按 o200k 分词估算。速度按相邻请求的时间差估算，扣除可识别的工具执行时间。远程会话和旧日志可能缺项。
- 界面偏好存放在本机的 `codex-powertools.display.v1`。工具不修改 Codex 安装包、账号、聊天记录或 `config.toml`。
- 增强模式在 Codex 运行期间开放随机的 `127.0.0.1` 调试端口。启动器核对端口、进程和客户端目录。其他本机进程仍可能通过该端口访问客户端，请只在可信设备上启用。退出助手不会关闭已打开的调试端口，请完整退出 Codex。

## 卸载

运行 `%LOCALAPPDATA%\CodexPowerTools\uninstall.cmd` 移除本工具的登录项和专用快捷方式。完全退出 Codex 后可删除该目录。下次从原图标启动即可恢复普通模式。

## 开发

构建后用 `desktop/test-port.ps1` 检查新旧目录及过期记录。需要在本机验证时，在已启用两项读数、有用量记录的对话中运行 `desktop/test-live.ps1`。加 `-Panel` 会短暂打开 PowerTools、进入显示设置再返回，不更改开关。`npm run test:desktop` 包含 100%、150%、200% 缩放下的布局测试。

仓库根目录依次执行 `npm ci`、`npm run build` 和 `npm run build:desktop`。Windows 安装包位于 `desktop/dist`。安装优先使用 Codex 自带的 Node.js，备用版本要求 22.14 或以上。可选托盘使用系统 .NET Framework 编译。

`npm run test:desktop` 使用本机 Chrome 和示例数据做离线测试。`desktop/test-launch.ps1` 测试启动保护逻辑。`desktop/test-windows.ps1` 用独立空白配置启动真实客户端，若需要登录则跳过登录后的交互测试。

基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools)，参考 [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) 的交互和 [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus) 的启动判断。Phosphor、Inter 和 Noto Sans SC 的授权见 licenses。
