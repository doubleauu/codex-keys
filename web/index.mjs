import { chord } from './bindings.mjs'
import { createUI } from './ui.mjs'

const visible = (el) =>
  el &&
  !el.closest('[hidden],[inert],[aria-hidden="true"]') &&
  el.getClientRects().length &&
  getComputedStyle(el).visibility !== 'hidden'
const all = (selector, root = document) => [...(root?.querySelectorAll(selector) ?? [])].filter(visible)
const first = (selector, root) => all(selector, root)[0]
const named = (selector, names, root) =>
  all(selector, root).find((el) =>
    names.includes(el.getAttribute('aria-label') || el.textContent.trim()),
  )
const click = (el) => {
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false
  el.click()
  return true
}
const focus = (el) => {
  if (!el) return false
  el.focus()
  el.select?.()
  return true
}
const rowSelector =
  '[role="treeitem"][data-thread-depth][data-row-key]:not([aria-disabled=true],[aria-description])'
const address = 'input[aria-label="搜索或输入网址"],input[aria-label="Search or enter an address"]'
const panel = () => first('[data-sidebar-right-panel][data-sidebar-right-open=true]')
const tabs = () => all('[data-dockkit-tab][role=tab]', panel())
const activeTab = () => tabs().find((tab) => tab.ariaSelected === 'true')
const conversation = () =>
  first('[data-conversation-variant=main]') ?? first('[data-cx-region=conversation]')
const rows = () => all(rowSelector, first('[data-cx-region=sidebar]'))
const sessionTabs = () =>
  all(
    'nav[aria-label="会话标签"] button[aria-label],nav[aria-label="Session tabs"] button[aria-label]',
  ).filter((el) => el.title && el.ariaLabel.startsWith(el.title + ' · '))
const selectedSessionTab = () => sessionTabs().find((el) => el.ariaCurrent === 'page')
const isCloseSession = (el) =>
  el?.matches('button[aria-label^="关闭标签“"],button[aria-label^="Close tab “"]')
const current = () => rows().find((el) => el.ariaSelected === 'true')
const activity = () => named('[role=region]', ['活动视图', 'Activity view'])
const getScope = () => first('[data-conversation-scroll]', conversation())
const isEditing = (el) => el?.closest('input,textarea,select,[contenteditable=true],[role=textbox]')
const tabBody = (tab) =>
  tab && first('div[data-sidebar-right-tab="' + CSS.escape(tab.dataset.dockkitTab) + '"]', panel())
const browserArea = (target) => {
  const area = panel()
  const body =
    target?.closest('div[data-sidebar-right-tab]') ??
    (area && (area.contains(target) || area.dataset.sidebarRightPanel === 'fullscreen')
      ? tabBody(activeTab())
      : null)
  return body && first(address, body) ? body : null
}

// This DOM event is also used by CodexHost's menu. The host resolves the current
// session, focused pane, modal guards, availability and confirmation dialogs.
function menu(command) {
  window.dispatchEvent(new CustomEvent('codexhost:menu-command', { detail: { command } }))
}

export function adjacent(items, selected, step) {
  if (!items.length) return
  const index = items.indexOf(selected)
  return items[
    index < 0 ? (step > 0 ? 0 : items.length - 1) : (index + step + items.length) % items.length
  ]
}

export function activate(api) {
  const { signal } = api
  const ui = createUI(api)
  const active = () => api.session.getActive()
  const unavailable = () => ui.note('当前视图无法执行此操作')
  const recent = []
  const closed = []
  let lastId,
    generation = 0
  function trackSession(session) {
    if (lastId !== session?.id) {
      ui.finder?.close(false)
      lastId = session?.id
    }
    if (!session || session.isBlank) return
    const i = recent.indexOf(session.id)
    if (i >= 0) recent.splice(i, 1)
    recent.unshift(session.id)
    recent.length = Math.min(7, recent.length)
  }
  trackSession(active())
  api.session.onChange(trackSession)

  // Wait only during a user action. Abandon a pending click if another action,
  // host navigation or deactivation intervenes.
  function after(resolve, run, fallback = unavailable) {
    const epoch = generation,
      id = active()?.id
    const started = performance.now()
    const tick = () => {
      if (signal.aborted || epoch !== generation || id !== active()?.id) return
      const result = resolve()
      if (result) run(result)
      else if (performance.now() - started < 1200) requestAnimationFrame(tick)
      else fallback()
    }
    tick()
  }
  function toolbar(kind) {
    const selector = kind === 'project' ? '[data-hero-project-trigger]' : '[data-hero-location-trigger]'
    if (!click(first(selector))) unavailable()
  }
  function standalone() {
    menu('session.new')
    const epoch = generation
    requestAnimationFrame(() => {
      if (signal.aborted || generation !== epoch) return
      after(
        () => first('[data-hero-project-trigger]'),
        (trigger) => {
          if (!click(trigger)) return unavailable()
          after(
            () => named('[data-hero-project-popover] [role=option]', ['不选择项目', 'No project']),
            click,
          )
        },
      )
    })
  }
  function rowAction(id) {
    const row = current()
    const trigger = row?.querySelector('[data-row-actions] button[aria-haspopup=menu]')
    const session = active()
    if (!trigger || !session || session.isBlank || !row.dataset.rowKey.endsWith(':' + session.id))
      return unavailable()
    const labels = {
      unread: ['标记为未读', 'Mark as unread'],
      pin: ['置顶会话', '取消置顶', 'Pin session', 'Unpin session'],
      link: ['复制会话链接', 'Copy session link'],
    }
    if (id === 'pin' && click(named('button', labels.pin, row.querySelector('[data-row-actions]'))))
      return
    if (!click(trigger)) return unavailable()
    after(
      () =>
        current() === row &&
        trigger.ariaExpanded === 'true' &&
        named('[role=menu] [role=menuitem]', labels[id]),
      click,
    )
  }

  function navigate(step, preferTabs) {
    const useTabs = preferTabs && tabs().length > 1
    const useSessionTabs = preferTabs && !useTabs && sessionTabs().length > 1
    const item = useTabs
      ? adjacent(tabs(), activeTab(), step)
      : useSessionTabs
        ? adjacent(sessionTabs(), selectedSessionTab(), step)
        : adjacent(rows(), current(), step)
    if (!item) return unavailable()
    if (item !== current() && !click(item)) unavailable()
  }
  function openRecent(n) {
    const ids = recent.filter((id) => id !== active()?.id)
    for (const el of all('[data-hero-recent-session]')) {
      const id = el.dataset.heroRecentSession
      if (!ids.includes(id) && id !== active()?.id) ids.push(id)
    }
    if (!ids[n] || !api.navigate) return ui.note('该位置还没有最近访问的会话')
    api.navigate.openThread(ids[n]).catch(unavailable)
  }
  function activityAction(clear) {
    const alreadyOpen = activity()
    if (!alreadyOpen) menu('session.activityView')
    after(activity, (region) => {
      if (clear) {
        const button = named('button', ['全部已读', 'Mark all read'], region)
        if (!click(button)) ui.note('没有可清除的未读标记')
        if (!alreadyOpen) menu('session.activityView')
      } else {
        const items = rows().filter((el) => el !== current())
        const next =
          items.find((el) => el.querySelector('[data-session-status=warning]')) ??
          items.find((el) =>
            el.querySelector('[data-session-status]:not([data-session-status=ongoing])'),
          )
        if (!click(next)) ui.note('已打开活动视图，暂无其他待处理会话')
      }
    })
  }

  function showPanel(callback) {
    if (!panel()) menu('sidebar.right.toggle')
    after(panel, callback)
  }
  function sideChat() {
    const entry = () => first('[data-sidebar-right-guide-entry="codexhost-side-chat"]', panel())
    showPanel((area) => {
      if (focus(first('[data-side-chat-input]', area))) return
      if (!entry() && !click(first('[data-dockkit-add-tab]', area))) return unavailable()
      after(entry, click)
    })
  }
  function toggleTool(terminal) {
    const selector = terminal ? '[data-sidebar-terminal]' : '[data-files-state]'
    if (first(selector, panel())) return menu('sidebar.right.toggle')
    if (!panel())
      return showPanel(() => {
        if (!first(selector, panel())) toggleTool(terminal)
      })
    const chip = tabs().find((el) =>
      terminal
        ? /^(终端|Terminal|PowerShell|pwsh|cmd|bash|zsh)(?:\.exe)?(\s|$)/i.test(el.innerText)
        : /^(工作区文件|文件|Workspace files|Files)$/.test(el.innerText),
    )
    if (!click(chip)) menu(terminal ? 'terminal.new' : 'workspace.files')
  }
  function layout(cycle) {
    const area = panel()
    if (!area)
      return showPanel((p) => {
        if (!cycle) click(first('[data-sidebar-right-mode=fullscreen]', p))
      })
    if (cycle && area.dataset.sidebarRightPanel === 'fullscreen') {
      click(first('[data-sidebar-right-mode=push]', area))
      menu('sidebar.right.toggle')
    } else click(first('[data-sidebar-right-mode]', area))
  }
  function remember(tab) {
    const body = tabBody(tab)
    const field = first(address, body)
    const title = tab.innerText.trim()
    let type
    if (field || /^(浏览器|Browser)$/.test(title)) type = 'browser.new'
    else if (
      first('[data-files-state]', body) ||
      /^(工作区文件|文件|Workspace files|Files)$/.test(title)
    )
      type = 'workspace.files'
    else if (/^(Git|Git 变更|Git changes)$/i.test(title)) type = 'workspace.git'
    else if (first('[data-side-chat-viewer]', body) || /^(侧边聊天|Side Chat)$/.test(title))
      type = 'side'
    if (!type) return
    const url = field && !field.matches(':focus') && /^https?:\/\//i.test(field.value) ? field.value : ''
    closed.unshift({ session: active()?.id, type, url })
    if (closed.length > 12) closed.pop()
  }
  function closeTabs(others) {
    const selected = activeTab()
    if (!selected) {
      const session = selectedSessionTab()
      if (!session) return unavailable()
      for (const tab of sessionTabs()) {
        if ((tab === session) === others) continue
        const close = tab.nextElementSibling
        if (isCloseSession(close)) click(close)
      }
      return
    }
    for (const tab of tabs()) {
      if ((tab === selected) === others) continue
      const close = first('[data-dockkit-tab-close]', tab)
      if (close) click(close)
    }
  }
  function reopen() {
    const i = closed.findIndex((entry) => entry.type === 'session' || entry.session === active()?.id)
    if (i < 0) return ui.note('没有可重新打开的工具标签页')
    const [{ type, url, session }] = closed.splice(i, 1)
    if (type === 'session') return api.navigate?.openThread(session).catch(unavailable)
    if (type === 'side') return sideChat()
    const old = activeTab()
    menu(type)
    // Put the previous URL in the address box. Never navigate a draft automatically.
    if (url)
      after(
        () => activeTab() !== old && first(address, tabBody(activeTab())),
        (field) => {
          focus(field)
          document.execCommand('insertText', false, url)
        },
      )
  }
  function locate(area) {
    if (area) return focus(first(address, area))
    const scope = tabBody(activeTab()) ?? panel()
    const editor = first('[data-inline-editor-textarea]', scope)
    const code = all('[data-code-preview] [data-code-block-content] .line', scope)
    if (!editor && !code.length && !first('[data-line-idx],[data-textpreview-line]', scope))
      return unavailable()
    const n = Number(window.prompt('跳转到行号'))
    if (!Number.isSafeInteger(n) || n < 1) return
    if (editor) {
      const lines = editor.value.split('\n')
      if (n > lines.length) return ui.note('超出文档行数')
      const pos = lines.slice(0, n - 1).reduce((sum, line) => sum + line.length + 1, 0)
      editor.focus()
      editor.setSelectionRange(pos, pos)
      editor.scrollTop = (n - 1) * parseFloat(getComputedStyle(editor).lineHeight)
      return
    }
    const line =
      code[n - 1] ??
      first('[data-line-idx="' + (n - 1) + '"],[data-textpreview-line="' + n + '"]', scope)
    if (!line) return ui.note('当前已加载的内容中没有该行')
    line.scrollIntoView({ block: 'center' })
  }
  function model(models) {
    const trigger = first(
      '[data-composer-toolbar] button[aria-label^="选择模型"],[data-composer-toolbar] button[aria-label^="Select model"]',
      conversation(),
    )
    if (!click(trigger)) return unavailable()
    if (models) after(() => first('[role=menu] [role=menuitem][aria-expanded=false]'), click)
  }
  function run(cmd, target, area) {
    const { id, command } = cmd
    if (command) return menu(command)
    if (id.startsWith('row')) {
      const row = rows()[Number(id.slice(3)) - 1]
      if (!row || (row !== current() && !click(row))) unavailable()
      return
    }
    if (id.startsWith('recent')) return openRecent(Number(id.slice(6)) - 1)
    switch (id) {
      case 'reference':
        return ui.reference()
      case 'standalone':
        return standalone()
      case 'panel':
      case 'terminal':
        return toggleTool(true)
      case 'tree':
        return toggleTool(false)
      case 'files':
        menu('workspace.files')
        return after(() => first('[data-files-search-input]', panel()), focus)
      case 'project':
      case 'environment':
        return toolbar(id)
      case 'effort':
      case 'models':
        return model(id === 'models')
      case 'attach': {
        const input = conversation()?.querySelector('[data-composer-tools] input[type=file]')
        if (!click(input)) unavailable()
        return
      }
      case 'codex':
        if (!click(first('[data-toolbar-fixed=harness]', conversation()))) return unavailable()
        return after(
          () => named('button[role=menuitem]', ['Codex']),
          (el) => {
            if (!click(el)) ui.note('Codex 当前不可用')
          },
        )
      case 'next':
      case 'prev':
        return navigate(id === 'next' ? 1 : -1, true)
      case 'prevRow':
      case 'nextRow':
        return navigate(id === 'nextRow' ? 1 : -1, false)
      case 'find':
        return getScope() ? ui.find(getScope()) : unavailable()
      case 'nextMatch':
      case 'lastMatch':
        return ui.finder?.move(id === 'nextMatch' ? 1 : -1)
      case 'link':
      case 'unread':
      case 'pin':
        return rowAction(id)
      case 'read':
      case 'attention':
        return activityAction(id === 'read')
      case 'copy': {
        const text = area ? first(address, area)?.value : active()?.cwd
        if (!text || !navigator.clipboard) return unavailable()
        return navigator.clipboard.writeText(text).then(
          () => ui.note(area ? '已复制网址' : '已复制工作目录'),
          () => ui.note('无法访问剪贴板'),
        )
      }
      case 'side':
        return sideChat()
      case 'expand':
      case 'layout':
        return layout(id === 'layout')
      case 'others':
      case 'close':
        return closeTabs(id === 'others')
      case 'reopen':
        return reopen()
      case 'location':
        return locate(
          area ??
            (target === document.body
              ? first(address, panel())?.closest('[data-sidebar-right-tab]')
              : null),
        )
      case 'webBack':
      case 'webNext':
      case 'reload': {
        const names = {
          webBack: ['后退', 'Back'],
          webNext: ['前进', 'Forward'],
          reload: ['刷新', 'Reload'],
        }
        if (!click(named('button', names[id], area))) unavailable()
        return
      }
      case 'fullscreen': {
        const change = document.fullscreenElement
          ? document.exitFullscreen?.()
          : document.documentElement.requestFullscreen?.()
        return change?.catch(unavailable)
      }
      case 'undo':
        return click(named('[role=status] button,[role=alert] button', ['撤销', 'undo', 'Undo']))
      default:
        return unavailable()
    }
  }

  function keydown(event) {
    // The management page may be in a shadow root. Never execute a shortcut being recorded.
    const key = chord(event)
    const path = event.composedPath()
    if (
      path.some((node) => node.matches?.('[data-codex-keys-page]')) &&
      (key !== 'Ctrl+/' || path.some((node) => node.matches?.('dialog[open]')))
    )
      return
    const cmd = ui.lookup(key)
    if (!cmd) {
      // A user may unbind "attention". Never turn that same gesture into
      // CodexHost Web's default archive operation in the main chat.
      if (key === 'Ctrl+Alt+A' && active() && !ui.root.contains(event.target)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      return
    }
    const target = event.composedPath()[0]
    if (
      !(target instanceof Element) ||
      ui.root.contains(target) ||
      target.closest('[data-composer-composing]')
    )
      return
    const { id } = cmd
    if (first('dialog[open],[aria-modal=true],[role=dialog],[role=menu]')) {
      if (key === 'Ctrl+Alt+A') event.preventDefault()
      return
    }
    const inTerminal = target.closest('.xterm,[data-sidebar-terminal]')
    if (inTerminal && !['terminal', 'panel', 'right', 'expand', 'layout', 'reference'].includes(id))
      return
    // In a secondary editor let local editing win. Never pass a colliding
    // archive / fork / page-close gesture through to the Web registry.
    if (
      !inTerminal &&
      isEditing(target) &&
      !target.closest('[data-composer-input]') &&
      !target.matches(address) &&
      ![
        'reference',
        'palette',
        'standalone',
        'project',
        'environment',
        'new',
        'preferences',
        'attention',
        'pin',
        'rename',
        'others',
        'expand',
        'right',
        'layout',
        'activity',
        'sidebar',
        'files',
        'terminal',
        'panel',
      ].includes(id) &&
      !(id === 'location' && target.matches('[data-inline-editor-textarea]'))
    )
      return
    const area = browserArea(target)
    if (!area && ['webBack', 'webNext', 'reload'].includes(id)) return
    if (
      id === 'undo' &&
      (isEditing(target) || !named('[role=status] button,[role=alert] button', ['撤销', 'undo', 'Undo']))
    )
      return
    if (['nextMatch', 'lastMatch'].includes(id) && !ui.finder) return
    if (id === 'find' && !getScope()) return
    if (id === 'close' && !activeTab() && !selectedSessionTab()) return
    if (id === 'copy' && window.getSelection()?.toString()) return
    if (target.matches(address) && ['undo', 'read'].includes(id)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat && !['prev', 'next', 'prevRow', 'nextRow', 'nextMatch', 'lastMatch'].includes(id))
      return
    generation++
    run(cmd, target, area)
  }
  window.addEventListener('keydown', keydown, { capture: true, signal })
  window.addEventListener(
    'click',
    (event) => {
      const tab = event.target.closest?.('[data-dockkit-tab-close]')?.closest('[data-dockkit-tab]')
      if (tab && panel()?.contains(tab)) remember(tab)
      const close = event.target.closest?.('button')
      if (isCloseSession(close)) {
        const button = close.previousElementSibling
        if (!sessionTabs().includes(button)) return
        const session = button.ariaLabel.slice(button.title.length + 3).split(' · ')[0]
        if (session) closed.unshift({ type: 'session', session })
        if (closed.length > 12) closed.pop()
      }
    },
    { capture: true, signal },
  )
  window.addEventListener(
    'pointerdown',
    () => {
      generation++
    },
    { capture: true, signal },
  )
  return () => {
    generation++
    ui.dispose()
  }
}
