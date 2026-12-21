# codex-powertools · Windows 独立版 0.7.0

基于 [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1 的轻量分支。支持 Windows 10/11 x64 商店版 Codex。使用客户端自带 Node.js，找不到时使用系统 Node.js 22.14 或更高版本。无需其他扩展宿主。

## 使用

1. 从本分支的 desktop 构建目录运行 `install.cmd`，或在解压后的独立版安装包中双击它。安装仅创建用户目录下的程序文件和桌面快捷方式，不关闭客户端，不设置自动启动。
2. 保存工作，完全退出当前普通 Codex，然后双击桌面 **Codex PowerTools**。原图标仍是普通模式。若窗口已在运行，启动器会等待用户自行退出。
3. 展开侧栏，在插件附近点击 **PowerTools**。页面提供当前会话用量概览、上下文明细、会话统计和显示设置。悬停输入框的百分比或速度可打开卡片，单击固定，Esc 关闭。在窄窗口中，标签会收为图标。
4. 使用桌面版的 `start.ps1 -Check` 检查运行时和启动类型。plain 表示普通模式，enhanced 表示经此启动器启动。卸载时运行安装目录的 `uninstall.cmd`，退出后可手动删除 `%LOCALAPPDATA%\CodexPowerTools`。

## 范围

保留上游的本机启动流程。增强入口会在 127.0.0.1 打开动态分配的 Chromium 调试端口，在本地 Codex 窗口加载组件。可访问端口的本机进程可能控制窗口，请仅在可信设备使用。程序不修改商店版安装包，不发送聊天到外部服务，不读取登录凭证，不启用自动更新、价格查询或模型探测。

只分析当前本地会话的日志。占用采用日志总量与窗口上限，更新受日志写入时机影响。分类使用本地 o200k 分词器估算，按实际用量校准。速度根据请求间隔估算，并扣除能匹配的并发工具时间。旧日志或远程会话可能缺少部分数据。侧栏入口不依赖日志存在。显示偏好只存放在本地页面的 codex-powertools.display.v1 键。

## 从源码构建

仓库根目录运行 `npm ci`、`npm run build`、`npm run build:desktop`。独立安装包的全部文件位于 `desktop/dist`，直接压缩该目录内容即可分发。运行 `npm run test:desktop` 进行离线测试，需要本机安装 Chrome。预览和测试只使用合成会话。若只需预览，运行 `node desktop/preview.mjs` 并打开生成的 `desktop/Preview.html`。

独立版复用上游的启动器、上下文分类与进度圆环。图标取自 @phosphor-icons/core 2.1.1 的 regular SVG，Inter 来自 @fontsource-variable/inter 5.3.2，Noto Sans SC 为包含界面用字的可变字体子集。相关授权位于 licenses 和上游 LICENSE。显示缩放和组件位置依赖桌面端 DOM，客户端更新后可能需要适配。
