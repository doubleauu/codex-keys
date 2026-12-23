import { bindings, chord, commands, nativeKeys, limitations } from '../web/bindings.mjs'

const groups = [...new Set(commands.map((c) => c.group))]
const readOnly = [
  ...nativeKeys.map(([label, keys]) => ({ label, keys: [keys], group: '由宿主处理' })),
  ...limitations.map(([label, keys]) => ({ label, keys: [keys], group: '暂不支持' })),
]
const categories = ['全部操作', ...groups, '由宿主处理', '暂不支持']
const normalize = (value) => value.toLowerCase().replace(/\s/g, '')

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
function caps(keys) {
  const wrap = make('span', '', 'ckp-keys')
  if (!keys.length) wrap.append(make('span', '未分配', 'ckp-unbound'))
  for (const key of keys) {
    const combo = make('span', '', 'ckp-combo')
    if (wrap.childElementCount) wrap.append(make('span', '或', 'ckp-or'))
    const parts = key.includes(' / ') || key.includes('++') ? [key] : key.split('+')
    for (const part of parts) combo.append(make('kbd', part))
    wrap.append(combo)
  }
  return wrap
}

export function mount(root, api) {
  const page = make('section', '', 'ckp')
  page.dataset.codexKeysPage = ''
  page.setAttribute('aria-label', '快捷键管理')
  page.innerHTML = `
    <header class="ckp-head">
      <div><h1>快捷键管理</h1><p>在这里修改组合键，或在聊天中按 <kbd>Ctrl</kbd> <kbd>/</kbd> 快速调整。</p></div>
      <button type="button" class="ckp-reset" disabled>恢复全部默认</button>
    </header>
    <div class="ckp-tools">
      <label class="ckp-search">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
        <input type="search" placeholder="搜索操作或组合键" aria-label="搜索操作或组合键">
      </label>
      <select class="ckp-category" aria-label="操作分类"></select>
      <select class="ckp-filter" aria-label="绑定状态">
        <option value="all">全部状态</option><option value="custom">已修改</option><option value="empty">未分配</option>
      </select>
    </div>
    <div class="ckp-message" role="status" aria-live="polite">正在读取设置…</div>
    <div class="ckp-layout"><nav aria-label="快捷键分类"></nav><div class="ckp-list"></div></div>
    <dialog aria-labelledby="ckp-edit-title"></dialog>`
  root.replaceChildren(page)
  const get = (selector) => page.querySelector(selector)
  const search = get('input'),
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

  function say(text, error = false) {
    message.textContent = text
    message.classList.toggle('ckp-error', error)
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
    const changed = cmd.id && Object.hasOwn(overrides, cmd.id)
    const canEdit = cmd.id && cmd.id !== 'reference' && ready && !invalid
    const row = make('div', '', 'ckp-row')
    if (cmd.id) row.dataset.action = cmd.id
    const name = make('div', '', 'ckp-name')
    name.append(make('span', cmd.label))
    if (changed) name.append(make('small', '默认键  ' + (cmd.keys.join(' / ') || '未分配')))
    const keys = caps(currentKeys(cmd))
    const actions = make('div', '', 'ckp-actions')
    if (canEdit) {
      const edit = button('修改', 'ckp-edit', () => openEditor(cmd, edit))
      edit.setAttribute('aria-label', '修改' + cmd.label)
      actions.append(edit)
      if (changed) {
        const restore = button('还原', 'ckp-restore', () =>
          save(change(cmd, undefined), '已还原「' + cmd.label + '」'),
        )
        restore.setAttribute('aria-label', '还原' + cmd.label)
        actions.append(restore)
      }
    } else if (cmd.id === 'reference') actions.append(make('small', '固定'))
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
    item.append(make('span', group), make('small'))
    if (i === groups.length + 1) item.classList.add('ckp-divider')
    menu.append(item)
    const option = make('option', group)
    option.value = group
    category.append(option)
    return item
  })
  function render() {
    if (disposed) return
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
      const title = make('h2', group)
      title.append(make('small', String(rows.length)))
      section.append(title, ...rows.map(showRow))
      content.append(section)
    }
    if (!content.childElementCount) {
      const empty = make('div', '', 'ckp-empty')
      empty.append(
        make('p', '没有符合条件的快捷键'),
        button('清除筛选', 'ckp-edit', () => {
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
      say(
        Object.keys(overrides).length
          ? '已修改 ' + Object.keys(overrides).length + ' 项'
          : '当前使用默认配置',
      )
    } catch {
      invalid = true
      say('已保存的按键设置有冲突，请恢复默认后重新分配。', true)
    }
    render()
    if (dialog.open && !busy) {
      closeEditor()
      say('其他窗口已更改按键，请重新选择要修改的操作。')
    }
  }
  function report(text) {
    if (dialog.open) get('.ckp-feedback').textContent = text
    else say(text, true)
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
        say(success)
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
    const title = make('h2', cmd ? '修改「' + cmd.label + '」' : '恢复全部默认快捷键？')
    title.id = 'ckp-edit-title'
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
    dialog.replaceChildren(title)
    if (cmd) {
      const info = make('p', '按下新的组合键后保存。按 Esc 取消，Backspace 清除绑定。')
      const preview = make('div', '', 'ckp-preview')
      preview.append(caps(currentKeys(cmd)))
      preview.tabIndex = 0
      preview.setAttribute('aria-label', '录制新快捷键')
      dialog.append(info, preview, make('p', '默认键  ' + (cmd.keys.join(' / ') || '未分配')))
      confirm.disabled = true
      const record = (key) => {
        candidate = key
        preview.replaceChildren(caps(key ? [key] : []))
        feedback.textContent = ''
        try {
          bindings(change(cmd, key))
          confirm.disabled = false
        } catch (err) {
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
      dialog.append(make('p', '所有自定义按键都会被清除。此操作会同步到使用同一宿主的窗口。'))
    }
    footer.append(cancel, confirm)
    dialog.append(feedback, footer)
    dialog.showModal()
    ;(cmd ? get('.ckp-preview') : cancel).focus()
  }

  reset.onclick = () => openEditor(null, reset)
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (!busy) closeEditor()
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
      say('读取设置失败。', true)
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
