import { bindings, chord, commands, nativeKeys, limitations } from './bindings.mjs'

function tag(type, text, className) {
  const el = document.createElement(type)
  if (text) el.textContent = text
  if (className) el.className = className
  return el
}
function button(text, run, label) {
  const el = tag('button', text)
  el.type = 'button'
  el.onclick = run
  if (label) el.setAttribute('aria-label', label)
  return el
}

export function createUI(api) {
  const mount = api.dom.mount(document.body)
  if (!mount) throw new Error('Codex Keys mount unavailable')
  const root = mount.container
  const toast = tag('div', '', 'ck-toast')
  toast.setAttribute('role', 'status')
  root.append(toast)
  let timer,
    overrides = {},
    keys = bindings(),
    dialog,
    finder,
    refreshDialog
  function note(message) {
    if (api.signal.aborted) return
    clearTimeout(timer)
    toast.textContent = message
    timer = setTimeout(() => {
      toast.textContent = ''
    }, 2300)
  }
  function configure(values) {
    if (api.signal.aborted) return
    const next = values?.bindings ?? {}
    try {
      keys = bindings(next)
      overrides = next
      refreshDialog?.()
    } catch {
      note('自定义按键存在冲突，保留上次可用设置')
    }
  }
  api.storage
    .get()
    .then(configure)
    .catch(() => note('无法读取改键设置，使用默认按键'))
  api.storage.onChange(configure)

  function reference() {
    if (dialog) return dialog.close()
    finder?.close()
    const box = (dialog = tag('dialog', '', 'ck-keys'))
    box.setAttribute('aria-label', 'Codex 快捷键')
    const head = tag('div', '', 'ck-head')
    const filter = tag('input')
    filter.placeholder = '搜索操作或按键，例如 终端、Ctrl+K'
    filter.setAttribute('aria-label', '搜索快捷键')
    const list = tag('div', '', 'ck-list')
    const status = tag('div', '', 'ck-status')
    status.setAttribute('role', 'status')
    let recording,
      saving = false
    const save = async (next) => {
      if (saving) return
      recording = null
      saving = true
      try {
        bindings(next)
        configure(await api.storage.set({ bindings: next }))
        status.textContent = '按键设置已保存'
      } catch (err) {
        status.textContent =
          err.message?.includes('已分配') || err.message?.includes('请使用')
            ? err.message
            : '保存失败，请检查宿主连接后重试。'
      } finally {
        saving = false
        render()
      }
    }
    const render = () => {
      const query = filter.value.toLowerCase().replace(/\s/g, '')
      let last
      list.replaceChildren()
      function row(group, title, text, cmd) {
        if (!(group + title + text + (cmd?.id ?? '')).toLowerCase().replace(/\s/g, '').includes(query))
          return
        if (last !== group) list.append(tag('h3', (last = group)))
        const el = tag('div', '', 'ck-row')
        el.append(tag('span', title))
        if (cmd && cmd.id !== 'reference') {
          const bind = button(
            recording === cmd.id ? '请按组合键…' : text || '未分配',
            () => {
              recording = cmd.id
              status.textContent = '按下新组合键，Backspace 取消分配，Esc 取消录制'
              render()
              list.querySelector('.ck-record')?.focus({ preventScroll: true })
            },
            '修改' + title,
          )
          if (recording === cmd.id) bind.className = 'ck-record'
          el.append(bind)
          if (Object.hasOwn(overrides, cmd.id))
            el.append(
              button('还原', () => {
                const next = { ...overrides }
                delete next[cmd.id]
                save(next)
              }),
            )
        } else el.append(tag('kbd', text))
        list.append(el)
      }
      for (const cmd of commands) {
        const labels = [...keys].filter(([, value]) => value === cmd).map(([key]) => key)
        row(cmd.group, cmd.label, labels.join('  /  '), cmd)
      }
      for (const [name, key] of nativeKeys) row('由宿主处理', name, key)
      for (const [name, key] of limitations) row('当前宿主未提供对应操作', name, key)
      if (!last) list.append(tag('p', '没有找到匹配的快捷键'))
    }
    head.append(
      tag('h2', 'Codex 快捷键'),
      button('恢复全部默认', () => save({})),
      button('×', () => box.close(), '关闭'),
    )
    filter.oninput = render
    filter.onfocus = () => {
      if (recording) {
        recording = null
        render()
      }
    }
    status.textContent = '点击右侧按键修改。系统和浏览器保留键可能优先响应。'
    box.append(head, filter, list, status)
    root.append(box)
    refreshDialog = render
    render()
    box.onclose = () => {
      refreshDialog = null
      box.remove()
      dialog = null
    }
    box.onclick = (event) => {
      const r = box.getBoundingClientRect()
      if (
        event.target === box &&
        (event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom)
      )
        box.close()
    }
    box.onkeydown = (event) => {
      if (event.isComposing || event.keyCode === 229) return
      event.stopPropagation()
      const key = chord(event)
      if (recording && key) {
        event.preventDefault()
        if (key === 'Escape') {
          recording = null
          status.textContent = '已取消录制'
          render()
        } else save({ ...overrides, [recording]: key === 'Backspace' ? '' : key })
      } else if (key === 'Ctrl+/') {
        event.preventDefault()
        box.close()
      }
    }
    box.showModal()
    filter.focus()
  }

  function find(scope) {
    if (finder) return finder.focus()
    const prev = document.activeElement
    const bar = tag('div', '', 'ck-find')
    const input = tag('input')
    input.placeholder = '在当前会话中查找'
    input.setAttribute('aria-label', input.placeholder)
    const count = tag('output')
    let ranges = [],
      index = 0,
      scheduled
    function clear() {
      for (const name of ['ck-matches', 'ck-active']) globalThis.CSS?.highlights?.delete(name)
    }
    function move(delta) {
      if (!ranges.length) return
      index = (index + delta + ranges.length) % ranges.length
      const range = ranges[index]
      if (globalThis.Highlight) CSS.highlights.set('ck-active', new Highlight(range))
      count.textContent = index + 1 + ' / ' + ranges.length
      const rect = range.getBoundingClientRect()
      const bounds = scope.getBoundingClientRect()
      if (scope.scrollHeight > scope.clientHeight)
        scope.scrollTop += rect.top - bounds.top - bounds.height / 2
      else range.startContainer.parentElement?.scrollIntoView({ block: 'center' })
    }
    function update() {
      clear()
      ranges = []
      const term = input.value
      count.textContent = term ? '0 / 0' : ''
      if (!term) return
      const matcher = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
      for (let n; (n = walker.nextNode()); ) {
        if (
          !n.data.trim() ||
          n.parentElement.closest(
            'button,script,style,[hidden],[aria-hidden=true],[data-composer-seat],[data-cx-web-ext-mount]',
          )
        )
          continue
        for (const m of n.data.matchAll(matcher)) {
          const r = document.createRange()
          r.setStart(n, m.index)
          r.setEnd(n, m.index + m[0].length)
          if (r.getClientRects().length) ranges.push(r)
        }
      }
      if (globalThis.Highlight) {
        const matches = new Highlight()
        for (const range of ranges) matches.add(range)
        CSS.highlights.set('ck-matches', matches)
      }
      index = Math.max(0, Math.min(index, ranges.length - 1))
      move(0)
    }
    const observer = new MutationObserver(() => {
      clearTimeout(scheduled)
      scheduled = setTimeout(update, 180)
    })
    observer.observe(scope, { subtree: true, childList: true, characterData: true })
    function close(restore = true) {
      observer.disconnect()
      clearTimeout(scheduled)
      clear()
      bar.remove()
      finder = null
      if (restore && prev?.isConnected) prev.focus({ preventScroll: true })
    }
    input.oninput = () => {
      index = 0
      update()
    }
    bar.onkeydown = (e) => {
      // Do not dispatch a host command while editing the search text.
      e.stopPropagation()
      const key = chord(e)
      if (!key) return
      const action = keys.get(key)?.id
      if (key === 'Escape') close()
      else if (key === 'Shift+Enter' || action === 'lastMatch') move(-1)
      else if (key === 'Enter' || action === 'nextMatch') move(1)
      else if (action === 'find') input.select()
      else return
      e.preventDefault()
    }
    bar.append(
      input,
      count,
      button('↑', () => move(-1), '上一个'),
      button('↓', () => move(1), '下一个'),
      button('×', () => close(), '关闭查找'),
    )
    root.append(bar)
    finder = {
      close,
      move,
      focus: () => {
        input.focus()
        input.select()
      },
    }
    finder.focus()
  }
  return {
    note,
    reference,
    find,
    lookup: (key) => keys.get(key),
    root,
    get finder() {
      return finder
    },
    dispose() {
      clearTimeout(timer)
      finder?.close(false)
      dialog?.close()
      mount.dispose()
    },
  }
}
