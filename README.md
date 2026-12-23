# Codex 快捷键 · Codex Keys

CodexHost 统一 Host 扩展。v1.1.0 新增独立管理页，和聊天中的 **Ctrl+/** 面板共享按键配置。快捷键在 Windows 上的 CodexHost 独立桌面壳（native-shell）及 Web 界面生效。官方 Codex Desktop 可打开管理页，按键仍由官方客户端自己处理。

## 安装

1. 打开 CodexHost 的“插件 → 导入插件 → 本地 .zip”。
2. 选择 [codex-keys-1.1.0.zip](outputs/codex-keys-1.1.0.zip)，安装后确认开关已启用。开发时也可以选择“本地目录”导入仓库根目录。
3. 在“插件 → 已安装 → Codex 快捷键”选择“打开页面”，或者直接选择插件工作区顶部的“Codex 快捷键”。官方桌面端的入口在“设置 → 插件页面”。

## 独立管理页

![快捷键管理页](outputs/management.png)

- 按操作名称、命令 ID 或组合键搜索，用分类和状态筛选查看已修改、未分配的按键。窄窗口将左栏收为分类下拉菜单。
- 点击“修改”，按下组合键后点“保存”。若与插件中其他操作冲突，会显示冲突项并阻止保存。按 Backspace 或点“清除绑定”后保存可取消分配。Esc 取消修改。
- 单项“还原”立即生效。“恢复全部默认”需要确认，清除同一宿主保存的全部自定义键位。宿主原生操作、暂不支持的操作和固定入口为只读。
- 在聊天窗口按 **Ctrl+/**，可按操作名或组合键搜索。点击按键后录入新组合，Backspace 取消分配，Esc 取消录制。单项改键替换这项操作的所有默认组合。Ctrl+/ 固定保留，防止失去改键入口。取消插件绑定后，宿主自身的键位可能仍会响应。

## 操作范围

- 按 [OpenAI 的 Windows 默认快捷键](https://developers.openai.com/codex/app/commands) 和本机 Codex 26.1218.5643.0 的默认绑定整理。共 66 个操作项、74 组默认绑定，数字键的每个位置分别计数。“搜索会话”默认未分配。输入、缩放和审批等由宿主接管的操作单列。
- 以 [CodexHost v0.56.1 插件开发规范](https://github.com/BytePioneer-AI/codex-host/blob/v0.56.1/.agents/skills/codexhost-add-desktop-extension/SKILL.md) 及 [Web 扩展接口](https://github.com/BytePioneer-AI/codex-host/blob/v0.56.1/packages/shared-contracts/src/web-native-extensions.ts) 为准。使用 manifestVersion 2、Web API v1、ESM 及独立样式。无 Node 后端，无远端脚本。改键用 api.storage 保存，最近会话及关闭记录只在窗口内存中保存。
- 通过 [宿主菜单事件](https://github.com/BytePioneer-AI/codex-host/blob/v0.56.1/apps/web-ui/packages/client/ui-codexhost/src/client/menu-commands.ts) 和界面已有的按钮、菜单触发操作。该事件及 DOM 标记可能随版本变化。没有读取私有 React 状态，也不会模拟审批、发送消息或直接改写会话数据。
- 禁用或卸载时释放监听器、查找高亮、观察器和托管界面。遇到按键冲突时，可从插件中心关闭本插件，或在 Ctrl+/ 中调整本插件键位。特别注意，CodexHost Web 自带的 Ctrl+Alt+A 是归档，本插件启用时该组合用于查看待处理会话。归档用 Ctrl+Shift+A。

## 与官方客户端的差异

| 场景 | 实际行为 |
| --- | --- |
| 底部面板、终端和布局 | Ctrl+J 和 Ctrl+反引号切换右侧终端。Ctrl+Shift+B 轮换右栏分栏、全屏和隐藏。F11 请求网页全屏，结果取决于宿主。终端内的 Ctrl+K、Ctrl+L 由终端程序解释，不保证清屏。 |
| 会话与标签页 | 轮换时依次优先使用右栏多个标签、可见的会话标签、侧栏会话。数字键按已渲染的侧栏顺序定位。最近访问按本窗口切换记录及首页最近会话补齐。会话菜单操作需要当前行可见。 |
| 关闭和重开 | 关闭仅针对宿主标签。重开支持带可识别会话 ID 的会话标签和部分工具类型。浏览器地址可回填时需要手动回车，不恢复页面状态、终端进程或未保存的编辑。 |
| 撤销与重做 | Ctrl+Z 可在归档提示可见时点击撤销。输入框保留原生编辑历史。应用级通用撤销、重做没有完整对应接口。 |
| 查找与行号 | Ctrl+F 在已渲染的主会话文本节点内做不区分大小写的字面查找。跨格式片段、折叠或未加载内容可能无法匹配。Ctrl+L 支持可识别的文件预览、文本编辑器、已加载的 Git 差异和内置浏览器地址框。 |
| 模型、项目和链接 | Alt+M 打开宿主模型列表，Alt+3 选择可用的 Codex Harness。项目和工作位置选择需要新会话页面。会话链接使用 CodexHost 的原生链接格式。Shift+Esc 使用活动视图的“全部已读”，包括该视图中的群聊。 |
| 键盘焦点 | 系统、浏览器或嵌入页面可能先处理 Ctrl+N、Ctrl+T、Ctrl+W、Ctrl+Tab、数字键等。网页内部跨域焦点无法向上透传所有按键。浏览器工具栏获得焦点时才能可靠地接收对应命令。 |
| 未接入的动作 | 退出整个应用、复制会话底层文件路径、运行首个环境动作、内置浏览器强制无缓存刷新和网页批注模式。Ctrl+/ 中可查到这些键的限制。 |

## 开发与验证

在仓库根目录用 PowerShell 运行以下命令。安装包包含清单、插件图标 `assets/icon.png` 和 web、page 下的六个运行文件。图标的矢量源文件保存在 `assets/icon.svg`。浏览器测试需 Chrome 和 playwright-core，可使用本机 CodexHost 自带的库。

```powershell
node --test tests/bindings.test.mjs
$env:PLAYWRIGHT_CORE = Join-Path $env:LOCALAPPDATA 'Programs/codexhost/app/web-modules/node_modules/playwright-core'
node tests/browser.cjs
& ./scripts/package.ps1
```

- 单元测试覆盖清单、默认绑定、键位归一化、组合输入、冲突和循环导航。
- tests/browser.cjs 使用独立的模拟页面，验证会话行、归档与重命名命令分发、标记未读、置顶、最近访问、查找、弹窗保护和卸载清理。还在 Shadow DOM 中验证管理页录制、冲突提示、保存失败后重试、同步、恢复默认和卸载清理。没有归档真实会话。
- 按[隔离测试规范](https://github.com/BytePioneer-AI/codex-host/blob/v0.56.1/.agents/skills/codexhost-isolated-testing/SKILL.md)在独立 CodexHost 0.56.1 Web 服务与无头 Chrome 中验证了 ZIP 导入、独立页面、宽窄窗口布局、管理页和快捷面板双向同步、开关、卸载、改键持久化、命令菜单、设置、工作区选择、模型与思考等级菜单、侧栏、文件、Git、终端、活动视图及浏览器标签。未在日常桌面窗口实测系统保留键，未使用已登录账号发送消息或验证真实审批。

## 默认绑定


### 常用

| 操作 | 组合键 |
| --- | --- |
| 命令菜单 | Ctrl+K、Ctrl+Shift+P |
| 设置 | Ctrl+, |
| 快捷键与改键 | Ctrl+/ |
| 打开文件夹 | Ctrl+O |
| 后退 | Ctrl+[ |
| 前进 | Ctrl+] |
| 切换左侧栏 | Ctrl+B、Ctrl+Shift+S |
| 切换底部面板（使用终端面板） | Ctrl+J |
| 切换终端 | Ctrl+反引号 |
| 清除未读标记 | Shift+Escape |
| 切换全屏 | F11 |
| 撤销上次归档 | Ctrl+Z |

### 会话

| 操作 | 组合键 |
| --- | --- |
| 新建会话 | Ctrl+N、Ctrl+Shift+O |
| 新建无项目会话 | Ctrl+Alt+O |
| 归档当前会话 | Ctrl+Shift+A |
| 标记为未读 | Ctrl+Shift+U |
| 置顶或取消置顶 | Ctrl+Alt+P |
| 重命名会话 | Ctrl+Alt+R |
| 打开侧边聊天 | Ctrl+Alt+S |
| 搜索会话 | 未分配 |
| 查找当前会话 | Ctrl+F |
| 下一个匹配项 | Ctrl+G、F3 |
| 上一个匹配项 | Shift+F3 |
| 上一个会话或标签页 | Ctrl+Shift+Tab、Ctrl+Shift+[、Ctrl+PageUp |
| 下一个会话或标签页 | Ctrl+Tab、Ctrl+Shift+]、Ctrl+PageDown |
| 上一条侧栏会话 | Ctrl+Alt+[ |
| 下一条侧栏会话 | Ctrl+Alt+] |
| 下一条待处理会话 | Ctrl+Alt+A |
| 切换活动视图 | Ctrl+Alt+U |
| 复制会话链接 | Ctrl+Alt+L |
| 复制工作目录或浏览器网址 | Ctrl+Shift+C |

### 输入

| 操作 | 组合键 |
| --- | --- |
| 选择推理等级 | Ctrl+Shift+M |
| 选择模型 | Alt+M |
| 选择项目 | Ctrl+Alt+Shift+O |
| 选择工作位置 | Ctrl+Alt+Shift+E |
| 切换到 Codex | Alt+3 |
| 添加文件 | Ctrl+U |

### 工作区

| 操作 | 组合键 |
| --- | --- |
| 搜索文件 | Ctrl+P |
| 切换文件树 | Ctrl+Shift+E |
| 打开 Git 变更 | Ctrl+Shift+G |
| 显示或隐藏工作区 | Ctrl+Alt+B |
| 新建浏览器标签页 | Ctrl+T |
| 轮换分栏、全屏和隐藏 | Ctrl+Shift+B |
| 进入或退出工作区全屏 | Ctrl+Shift+F |
| 关闭当前标签页 | Ctrl+W、Ctrl+F4 |
| 重新打开已关闭的标签页 | Ctrl+Shift+T |
| 关闭其他标签页 | Ctrl+Alt+W |
| 定位到行或聚焦地址栏 | Ctrl+L |
| 浏览器后退 | Alt+ArrowLeft |
| 浏览器前进 | Alt+ArrowRight |
| 刷新浏览器页面 | Ctrl+R |

### 按序号切换

| 操作 | 组合键 |
| --- | --- |
| 侧栏会话 1 | Ctrl+1 |
| 侧栏会话 2 | Ctrl+2 |
| 侧栏会话 3 | Ctrl+3 |
| 侧栏会话 4 | Ctrl+4 |
| 侧栏会话 5 | Ctrl+5 |
| 侧栏会话 6 | Ctrl+6 |
| 侧栏会话 7 | Ctrl+7 |
| 侧栏会话 8 | Ctrl+8 |
| 侧栏会话 9 | Ctrl+9 |
| 最近访问 1 | Ctrl+Alt+1 |
| 最近访问 2 | Ctrl+Alt+2 |
| 最近访问 3 | Ctrl+Alt+3 |
| 最近访问 4 | Ctrl+Alt+4 |
| 最近访问 5 | Ctrl+Alt+5 |
| 最近访问 6 | Ctrl+Alt+6 |
