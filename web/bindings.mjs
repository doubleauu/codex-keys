// Physical key names keep shortcuts working with Chinese input and shifted punctuation.
const symbols = {
  Slash: '/',
  Comma: ',',
  Period: '.',
  BracketLeft: '[',
  BracketRight: ']',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
}
export function chord(event) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    ['Dead', 'Process', 'Unidentified'].includes(event.key) ||
    event.getModifierState?.('AltGraph')
  )
    return ''
  const { code, ctrlKey, altKey, shiftKey, metaKey } = event
  if (!code || /^(Control|Shift|Alt|Meta)(Right|Left)$/.test(code)) return ''
  const key = symbols[code] ?? code.replace(/^(Key|Digit)/, '')
  return [ctrlKey && 'Ctrl', metaKey && 'Meta', altKey && 'Alt', shiftKey && 'Shift', key]
    .filter(Boolean)
    .join('+')
}

const groups = {
  常用: [
    ['palette', '命令菜单', 'Ctrl+K Ctrl+Shift+P', 'commandPalette.open'],
    ['preferences', '设置', 'Ctrl+,', 'settings.open'],
    ['reference', '快捷键与改键', 'Ctrl+/'],
    ['folder', '打开文件夹', 'Ctrl+O', 'workspace.add'],
    ['back', '后退', 'Ctrl+[', 'navigation.back'],
    ['forward', '前进', 'Ctrl+]', 'navigation.forward'],
    ['sidebar', '切换左侧栏', 'Ctrl+B Ctrl+Shift+S', 'sidebar.left.toggle'],
    ['panel', '切换底部面板（使用终端面板）', 'Ctrl+J'],
    ['terminal', '切换终端', 'Ctrl+`'],
    ['read', '清除未读标记', 'Shift+Escape'],
    ['fullscreen', '切换全屏', 'F11'],
    ['undo', '撤销上次归档', 'Ctrl+Z'],
  ],
  会话: [
    ['new', '新建会话', 'Ctrl+N Ctrl+Shift+O', 'session.new'],
    ['standalone', '新建无项目会话', 'Ctrl+Alt+O'],
    ['archive', '归档当前会话', 'Ctrl+Shift+A', 'session.archive'],
    ['unread', '标记为未读', 'Ctrl+Shift+U'],
    ['pin', '置顶或取消置顶', 'Ctrl+Alt+P'],
    ['rename', '重命名会话', 'Ctrl+Alt+R', 'session.rename'],
    ['side', '打开侧边聊天', 'Ctrl+Alt+S'],
    ['search', '搜索会话', '', 'session.search'],
    ['find', '查找当前会话', 'Ctrl+F'],
    ['nextMatch', '下一个匹配项', 'Ctrl+G F3'],
    ['lastMatch', '上一个匹配项', 'Shift+F3'],
    ['prev', '上一个会话或标签页', 'Ctrl+Shift+Tab Ctrl+Shift+[ Ctrl+PageUp'],
    ['next', '下一个会话或标签页', 'Ctrl+Tab Ctrl+Shift+] Ctrl+PageDown'],
    ['prevRow', '上一条侧栏会话', 'Ctrl+Alt+['],
    ['nextRow', '下一条侧栏会话', 'Ctrl+Alt+]'],
    ['attention', '下一条待处理会话', 'Ctrl+Alt+A'],
    ['activity', '切换活动视图', 'Ctrl+Alt+U', 'session.activityView'],
    ['link', '复制会话链接', 'Ctrl+Alt+L'],
    ['copy', '复制工作目录或浏览器网址', 'Ctrl+Shift+C'],
  ],
  输入: [
    ['effort', '选择推理等级', 'Ctrl+Shift+M'],
    ['models', '选择模型', 'Alt+M'],
    ['project', '选择项目', 'Ctrl+Alt+Shift+O'],
    ['environment', '选择工作位置', 'Ctrl+Alt+Shift+E'],
    ['codex', '切换到 Codex', 'Alt+3'],
    ['attach', '添加文件', 'Ctrl+U'],
  ],
  工作区: [
    ['files', '搜索文件', 'Ctrl+P'],
    ['tree', '切换文件树', 'Ctrl+Shift+E'],
    ['review', '打开 Git 变更', 'Ctrl+Shift+G', 'workspace.git'],
    ['right', '显示或隐藏工作区', 'Ctrl+Alt+B', 'sidebar.right.toggle'],
    ['browser', '新建浏览器标签页', 'Ctrl+T', 'browser.new'],
    ['layout', '轮换分栏、全屏和隐藏', 'Ctrl+Shift+B'],
    ['expand', '进入或退出工作区全屏', 'Ctrl+Shift+F'],
    ['close', '关闭当前标签页', 'Ctrl+W Ctrl+F4'],
    ['reopen', '重新打开已关闭的标签页', 'Ctrl+Shift+T'],
    ['others', '关闭其他标签页', 'Ctrl+Alt+W'],
    ['location', '定位到行或聚焦地址栏', 'Ctrl+L'],
    ['webBack', '浏览器后退', 'Alt+ArrowLeft'],
    ['webNext', '浏览器前进', 'Alt+ArrowRight'],
    ['reload', '刷新浏览器页面', 'Ctrl+R'],
  ],
  按序号切换: [
    ...Array.from({ length: 9 }, (_, i) => ['row' + (i + 1), '侧栏会话 ' + (i + 1), 'Ctrl+' + (i + 1)]),
    ...Array.from({ length: 6 }, (_, i) => [
      'recent' + (i + 1),
      '最近访问 ' + (i + 1),
      'Ctrl+Alt+' + (i + 1),
    ]),
  ],
}
export const commands = Object.entries(groups).flatMap(([group, rows]) =>
  rows.map(([id, label, keys, command]) => ({
    id,
    label,
    group,
    keys: keys ? keys.split(' ') : [],
    command,
  })),
)

export const nativeKeys = [
  ['放大 / 缩小 / 重置（含数字键盘）', 'Ctrl++ / Ctrl+- / Ctrl+0'],
  ['历史输入（空输入框）', '↑'],
  ['审批请求由宿主处理', 'Enter / Esc'],
  ['输入框撤销 / 重做', 'Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z'],
  ['终端控制键由终端处理', 'Ctrl+L / Ctrl+K'],
  ['历史导航', '鼠标后退 / 前进'],
]

export const limitations = [
  ['退出应用（由系统管理窗口）', 'Ctrl+Q'],
  ['重做应用操作（编辑器内仍可用）', 'Ctrl+Y / Ctrl+Shift+Z'],
  ['复制会话文件路径', 'Ctrl+Alt+Shift+C'],
  ['运行首个环境操作', 'Win+Shift+D'],
  ['强制无缓存刷新内置浏览器', 'Ctrl+Shift+R'],
  ['浏览器批注模式', 'Ctrl+Shift+.'],
]

export function validBinding(key) {
  return (
    typeof key === 'string' &&
    key.length <= 50 &&
    /^(?:(?:Ctrl\+|Meta\+|Alt\+)(?:Meta\+)?(?:Alt\+)?(?:Shift\+)?[A-Za-z0-9,./;'`=\[\]\\-]+|(?:Shift\+)?F(?:[1-9]|1[0-2]))$/.test(
      key,
    ) &&
    !/^(?:Ctrl|Meta)\+(?:[ACVXY]|Shift\+Z|0|=|-|Shift\+=|Numpad(?:Add|Subtract|0))$/.test(key)
  )
}

// A custom key replaces all aliases for its own command. Apply the entire map atomically.
export function bindings(overrides = {}) {
  const map = new Map()
  for (const cmd of commands) {
    const custom = Object.hasOwn(overrides, cmd.id) && cmd.id !== 'reference'
    const keys = custom ? (overrides[cmd.id] === '' ? [] : [overrides[cmd.id]]) : cmd.keys
    for (const key of keys) {
      if (custom && !validBinding(key)) throw new Error('请使用组合键或 F1–F12，避开常用编辑和缩放键')
      if (map.has(key))
        throw new Error(key + ' 已分配给「' + (custom ? map.get(key).label : cmd.label) + '」')
      map.set(key, cmd)
    }
  }
  return map
}
