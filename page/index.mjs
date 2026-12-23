import { bindings, chord, commands, nativeKeys, limitations } from '../web/bindings.mjs'

const groups = [...new Set(commands.map((c) => c.group))]
const readOnly = [
  ...nativeKeys.map(([label, keys]) => ({ label, keys: [keys], group: '由宿主处理' })),
  ...limitations.map(([label, keys]) => ({ label, keys: [keys], group: '暂不支持' })),
]
const categories = ['全部操作', ...groups, '由宿主处理', '暂不支持']
const groupHints = {
  由宿主处理: '由 CodexHost、系统或终端直接响应，此处仅作速查',
  暂不支持: '当前宿主未提供对应接口，此处仅列出官方默认键位',
}
const normalize = (value) => value.toLowerCase().replace(/\s/g, '')

const closeIcon = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8"/></svg>`

function make(tag, text, cls) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  return el
}
function button(text, cls, run) {
  const el = make('button', text, cls)
  el.type = 'button'
  el.onclick = run
  return el
}
function splitKey(key) {
  if (key.endsWith('++')) return [...key.slice(0, -2).split('+').filter(Boolean), '+']
  if (key.includes(' / ')) return [key]
  return key.split('+')
}
function caps(keys) {
  const wrap = make('span', '', 'ckp-keys')
  const expanded = keys.flatMap((key) => (key.includes(' / ') ? key.split(' / ') : [key]))
  if (!expanded.length) {
    wrap.append(make('span', '未分配', 'ckp-unbound'))
    return wrap
  }
  for (const key of expanded) {
    const combo = make('span', '', 'ckp-combo')
    if (wrap.childElementCount) wrap.append(make('span', '或', 'ckp-or'))
    const parts = splitKey(key)
    parts.forEach((part, idx) => {
      if (idx) {
        const plus = make('span', '+', 'ckp-plus')
        plus.setAttribute('aria-hidden', 'true')
        combo.append(plus)
      }
      combo.append(make('kbd', part))
    })
    wrap.append(combo)
  }
  return wrap
}

export function mount(root, api) {
  const page = make('section', '', 'ckp')
  page.dataset.codexKeysPage = ''
  page.setAttribute('aria-label', '快捷键管理')
  page.innerHTML = `
    <div class="ckp-inner">
      <header class="ckp-head">
        <div class="ckp-title-copy">
          <h1>快捷键管理</h1>
          <p>管理独立桌面端与 Web 的组合键，或在聊天中按 <span class="ckp-inline-combo"><kbd>Ctrl</kbd><span class="ckp-plus" aria-hidden="true">+</span><kbd>/</kbd></span> 快速调整。</p>
        </div>
        <div class="ckp-head-actions">
          <button type="button" class="ckp-reset" disabled>恢复全部默认</button>
        </div>
      </header>
      <div class="ckp-bar">
        <div class="ckp-tools">
          <label class="ckp-search">
            <svg class="ckp-search-icon" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.8"/><path d="m11 11 3.2 3.2"/></svg>
            <input type="search" placeholder="搜索操作、命令或组合键" aria-label="搜索操作或组合键">
            <button type="button" class="ckp-search-clear" aria-label="清空搜索" hidden>${closeIcon}</button>
          </label>
          <div class="ckp-selects">
            <select class="ckp-category" aria-label="操作分类"></select>
            <select class="ckp-filter" aria-label="绑定状态">
              <option value="all">全部状态</option><option value="custom">已修改</option><option value="empty">未分配</option>
            </select>
          </div>
        </div>
        <div class="ckp-meta">
          <div class="ckp-message" role="status" aria-live="polite">正在读取设置…</div>
        </div>
      </div>
      <div class="ckp-layout"><nav aria-label="快捷键分类"></nav><div class="ckp-list"></div></div>
    </div>
    <dialog aria-labelledby="ckp-edit-title"></dialog>`
  root.replaceChildren(page)
  const get = (selector) => page.querySelector(selector)
  const search = get('input'),
    clearSearch = get('.ckp-search-clear'),
    category = get('.ckp-category'),
    filter = get('.ckp-filter')
  const menu = get('nav'),
    list = get('.ckp-list'),
    reset = get('.ckp-reset')
  const message = get('.ckp-message'),
    dialog = get('dialog')
  let overrides = {},
    ready = false,
    busy = false,
    disposed = false,
    revision = 0
  let returnTo,
    invalid = false

  function say(text, tone = 'neutral') {
    message.textContent = text
    const isError = tone === true || tone === 'error'
    message.classList.toggle('ckp-error', isError)
    message.dataset.tone = isError ? 'error' : tone === 'custom' ? 'custom' : 'neutral'
  }
  function currentKeys(cmd) {
    if (!cmd.id || !Object.hasOwn(overrides, cmd.id)) return cmd.keys
    return overrides[cmd.id] ? [overrides[cmd.id]] : []
  }
  function matches(cmd) {
    const words = [cmd.label, cmd.id, cmd.group, ...currentKeys(cmd), ...cmd.keys].join(' ')
    if (!normalize(words).includes(normalize(search.value))) return false
    if (filter.value === 'custom') return !!cmd.id && Object.hasOwn(overrides, cmd.id)
    if (filter.value === 'empty') return currentKeys(cmd).length === 0
    return true
  }
  function showRow(cmd) {
    const changed = Boolean(cmd.id && Object.hasOwn(overrides, cmd.id))
    const canEdit = Boolean(cmd.id && cmd.id !== 'reference' && ready && !invalid)
    const row = make('div', '', 'ckp-row')
    if (cmd.id) row.dataset.action = cmd.id
    if (changed) row.dataset.changed = 'true'
    if (!canEdit) row.dataset.readonly = 'true'

    const name = make('div', '', 'ckp-name')
    const titleLine = make('div', '', 'ckp-label-line')
    if (changed) {
      const dot = make('span', '', 'ckp-dot')
      dot.setAttribute('aria-hidden', 'true')
      titleLine.append(dot)
    }
    titleLine.append(make('span', cmd.label, 'ckp-label'))
    name.append(titleLine)
    if (changed) name.append(make('small', '默认  ' + (cmd.keys.join(' / ') || '未分配'), 'ckp-default'))

    const keys = caps(currentKeys(cmd))
    const actions = make('div', '', 'ckp-actions')
    if (canEdit) {
      if (changed) {
        const restore = button('还原', 'ckp-restore', () =>
          save(change(cmd, undefined), '已还原「' + cmd.label + '」'),
        )
        restore.setAttribute('aria-label', '还原' + cmd.label)
        actions.append(restore)
      }
      const edit = button('修改', 'ckp-edit', () => openEditor(cmd, edit))
      edit.setAttribute('aria-label', '修改' + cmd.label)
      actions.append(edit)
    } else if (cmd.id === 'reference') {
      actions.append(make('span', '固定', 'ckp-tag'))
    }
    row.append(name, keys, actions)
    return row
  }

  const navItems = categories.map((group, i) => {
    const item = button('', 'ckp-nav', () => {
      category.value = group
      render()
      if (list.getBoundingClientRect().top < menu.getBoundingClientRect().top - 1)
        page.scrollIntoView({ block: 'start' })
    })
    item.append(make('span', group, 'ckp-nav-label'), make('small', '', 'ckp-count'))
    if (i === groups.length + 1) item.classList.add('ckp-divider')
    menu.append(item)
    const option = make('option', group)
    option.value = group
    category.append(option)
    return item
  })

  function render() {
    if (disposed) return
    clearSearch.hidden = !search.value
    const items = [...commands, ...readOnly].filter(matches)
    const changed = Object.keys(overrides).length
    reset.disabled = !ready || busy || (!changed && !invalid)
    navItems.forEach((item, i) => {
      const group = categories[i]
      const count = i ? items.filter((c) => c.group === group).length : items.length
      item.lastElementChild.textContent = String(count)
      item.setAttribute('aria-pressed', String(category.value === group))
      category.options[i].textContent = group + ' (' + count + ')'
    })
    const content = document.createDocumentFragment()
    for (const group of categories.slice(1)) {
      if (category.selectedIndex > 0 && group !== category.value) continue
      const rows = items.filter((c) => c.group === group)
      if (!rows.length) continue
      const section = make('section', '', 'ckp-group')
      if (!groups.includes(group)) section.dataset.readonly = 'true'
      const header = make('div', '', 'ckp-group-head')
      const title = make('h2', group)
      title.append(make('small', String(rows.length), 'ckp-group-count'))
      header.append(title)
      if (groupHints[group]) header.append(make('span', groupHints[group], 'ckp-group-hint'))
      const card = make('div', '', 'ckp-card')
      card.append(...rows.map(showRow))
      section.append(header, card)
      content.append(section)
    }
    if (!content.childElementCount) {
      const empty = make('div', '', 'ckp-empty')
      empty.append(
        make('p', '没有符合条件的快捷键', 'ckp-empty-title'),
        make('p', '试试清空关键词，或切回全部状态与全部分类。', 'ckp-empty-sub'),
        button('清除筛选', 'ckp-empty-btn', () => {
          search.value = ''
          category.selectedIndex = 0
          filter.value = 'all'
          render()
          search.focus()
        }),
      )
      content.append(empty)
    }
    list.replaceChildren(content)
  }

  function change(cmd, key) {
    const next = { ...overrides }
    if (
      key === undefined ||
      (!key && !cmd.keys.length) ||
      (cmd.keys.length === 1 && key === cmd.keys[0])
    )
      delete next[cmd.id]
    else next[cmd.id] = key
    return next
  }

  function accept(data) {
    if (disposed) return
    revision++
    ready = true
    try {
      const values = data?.bindings ?? {}
      bindings(values)
      overrides = Object.fromEntries(
        commands
          .filter((c) => c.id !== 'reference' && Object.hasOwn(values, c.id))
          .map((c) => [c.id, values[c.id]]),
      )
      invalid = false
      const count = Object.keys(overrides).length
      say(count ? '已自定义 ' + count + ' 项快捷键' : '当前使用默认配置', count ? 'custom' : 'neutral')
    } catch {
      invalid = true
      say('已保存的按键设置有冲突，请恢复默认后重新分配。', 'error')
    }
    render()
    if (dialog.open && !busy) {
      closeEditor()
      say('其他窗口已更改按键，请重新选择要修改的操作。')
    }
  }

  function report(text) {
    if (dialog.open) {
      const fb = get('.ckp-feedback')
      if (fb) fb.textContent = text
    } else say(text, 'error')
  }

  async function save(next, success) {
    if (busy || !ready || disposed) return
    try {
      bindings(next)
    } catch (err) {
      return report(err.message)
    }
    busy = true
    page.setAttribute('aria-busy', 'true')
    const version = revision
    try {
      const saved = await api.storage.set({ bindings: next })
      if (disposed) return
      if (version === revision) accept(saved)
      if (!invalid) {
        if (dialog.open) closeEditor()
        say(success, Object.keys(overrides).length ? 'custom' : 'neutral')
      }
    } catch {
      if (!disposed) report('保存失败，原设置已保留。请检查连接后重试。')
    } finally {
      busy = false
      page.removeAttribute('aria-busy')
      reset.disabled = !ready || (!invalid && !Object.keys(overrides).length)
    }
  }

  function closeEditor() {
    dialog.close()
    const target = returnTo?.isConnected
      ? returnTo
      : returnTo?.ariaLabel &&
        [...list.querySelectorAll('.ckp-edit')].find((btn) => btn.ariaLabel === returnTo.ariaLabel)
    ;(target || search).focus({ preventScroll: true })
  }

  function openEditor(cmd, trigger) {
    if (busy) return
    returnTo = trigger
    let candidate
    const head = make('div', '', 'ckp-dialog-head')
    const title = make('h2', cmd ? '修改「' + cmd.label + '」' : '恢复全部默认快捷键？')
    title.id = 'ckp-edit-title'
    const closeBtn = button('', 'ckp-dialog-close', () => {
      if (!busy) closeEditor()
    })
    closeBtn.setAttribute('aria-label', '关闭')
    closeBtn.innerHTML = closeIcon
    head.append(title, closeBtn)

    const feedback = make('p', '', 'ckp-feedback')
    feedback.setAttribute('role', 'alert')
    const footer = make('div', '', 'ckp-footer')
    const cancel = button('取消', 'ckp-cancel', () => {
      if (!busy) closeEditor()
    })
    const confirm = button(cmd ? '保存' : '确认恢复', 'ckp-primary', () =>
      save(
        cmd ? change(cmd, candidate) : {},
        cmd ? '已保存「' + cmd.label + '」' : '已恢复全部默认快捷键',
      ),
    )
    dialog.replaceChildren(head)
    if (cmd) {
      const info = make('p', '焦点位于下方录入区时直接按下组合键，支持 Enter 保存、Backspace 清除。', 'ckp-dialog-desc')
      const preview = make('div', '', 'ckp-preview')
      preview.tabIndex = 0
      preview.setAttribute('aria-label', '录制新快捷键')
      const stageKeys = make('div', '', 'ckp-stage-keys')
      stageKeys.append(caps(currentKeys(cmd)))
      const stageHint = make('span', '等待输入组合键…', 'ckp-stage-hint')
      preview.append(stageKeys, stageHint)
      const defLine = make('p', '默认键：' + (cmd.keys.join(' / ') || '未分配'), 'ckp-dialog-default')
      dialog.append(info, preview, defLine)
      confirm.disabled = true
      const record = (key) => {
        candidate = key
        stageKeys.replaceChildren(caps(key ? [key] : []))
        feedback.textContent = ''
        try {
          bindings(change(cmd, key))
          preview.dataset.state = key ? 'valid' : 'cleared'
          stageHint.textContent = key ? '按 Enter 或点击保存生效' : '将清除绑定，保存后生效'
          confirm.disabled = false
        } catch (err) {
          preview.dataset.state = 'conflict'
          stageHint.textContent = '组合键冲突或不可用'
          feedback.textContent = err.message
          confirm.disabled = true
        }
      }
      footer.append(
        button('清除绑定', 'ckp-clear', () => {
          if (!busy) {
            record('')
            preview.focus()
          }
        }),
      )
      preview.onkeydown = (e) => {
        if (e.isComposing || e.keyCode === 229 || e.repeat || busy) return
        const key = chord(e)
        if (!key || ['Tab', 'Shift+Tab', 'Escape'].includes(key)) return
        e.preventDefault()
        if (key === 'Enter' && !confirm.disabled) return confirm.click()
        record(key === 'Backspace' ? '' : key)
      }
    } else {
      dialog.append(
        make('p', '所有自定义按键都会被清除并恢复为默认配置。此操作会同步到使用同一宿主的窗口。', 'ckp-dialog-desc'),
      )
    }
    footer.append(cancel, confirm)
    dialog.append(feedback, footer)
    dialog.showModal()
    ;(cmd ? get('.ckp-preview') : cancel).focus()
  }

  reset.onclick = () => openEditor(null, reset)
  clearSearch.onclick = () => {
    search.value = ''
    render()
    search.focus()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (!busy) closeEditor()
  }
  dialog.onclick = (e) => {
    if (e.target === dialog && !busy) {
      const r = dialog.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeEditor()
    }
  }
  page.onkeydown = (e) => {
    if (dialog.open || e.target === search || e.ctrlKey || e.metaKey || e.altKey) e.stopPropagation()
  }
  search.oninput = filter.onchange = category.onchange = render
  render()
  const stop = api.storage.onChange(accept)
  async function load() {
    const version = revision
    try {
      const data = await api.storage.get()
      if (version === revision) accept(data)
    } catch {
      if (disposed || version !== revision) return
      say('读取设置失败。', 'error')
      message.append(button('重试', 'ckp-edit', load))
    }
  }
  load()
  function dispose() {
    if (disposed) return
    disposed = true
    stop?.()
    if (dialog.open) dialog.close()
    page.remove()
    api.signal.removeEventListener('abort', dispose)
  }
  api.signal.addEventListener('abort', dispose, { once: true })
  return dispose
}
