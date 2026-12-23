import { bindings, chord, commands, nativeKeys, limitations } from './bindings.mjs'

const brandIcon = `<svg class="ck-mark" viewBox="0 0 36 36" width="22" height="22" aria-hidden="true">
  <defs>
    <linearGradient id="ck-bg" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0%" stop-color="#144175"/>
      <stop offset="100%" stop-color="#071B36"/>
    </linearGradient>
    <linearGradient id="ck-jade" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stop-color="#29D4A6"/>
      <stop offset="100%" stop-color="#0F8E6D"/>
    </linearGradient>
  </defs>
  <rect width="36" height="36" rx="9" fill="url(#ck-bg)"/>
  <rect x="19.2" y="4.8" width="12" height="11.6" rx="2.8" fill="#174477" stroke="#fff" stroke-opacity=".14" stroke-width=".6"/>
  <rect x="4.8" y="19.6" width="12" height="11.6" rx="2.8" fill="#133863" stroke="#fff" stroke-opacity=".12" stroke-width=".6"/>
  <rect x="4.8" y="4.8" width="12" height="12" rx="2.8" fill="#B9C8DC"/>
  <rect x="4.8" y="4.8" width="12" height="10.7" rx="2.6" fill="#F8FAFC"/>
  <path d="M8.1 11.4 10.8 8.3 13.5 11.4" fill="none" stroke="#082040" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="19.2" y="19.6" width="12" height="12" rx="2.8" fill="#08694F"/>
  <rect x="19.2" y="19.6" width="12" height="10.7" rx="2.6" fill="url(#ck-jade)"/>
  <path d="M27.1 22.1 23.3 27.9" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
</svg>`

const icons = {
  search: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.8"/><path d="m11 11 3.2 3.2"/></svg>`,
  close: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8"/></svg>`,
  up: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 9.8 8 6l3.8 3.8"/></svg>`,
  down: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 6.2 8 10l3.8-3.8"/></svg>`,
}

function tag(type, text, className) {
  const el = document.createElement(type)
  if (text) el.textContent = text
  if (className) el.className = className
  return el
}
function button(text, run, label, className) {
  const el = tag('button', text, className)
  el.type = 'button'
  el.onclick = run
  if (label) el.setAttribute('aria-label', label)
  return el
}
function iconButton(svg, run, label, className) {
  const el = button('', run, label, className)
  el.innerHTML = svg
  return el
}
function splitKey(key) {
  if (key.endsWith('++')) return [...key.slice(0, -2).split('+').filter(Boolean), '+']
  return key.split('+')
}
// Inline spans with zero inter-element whitespace keep button.innerText exact (e.g. "Ctrl+Shift+H").
function fillCaps(container, keyList) {
  const expanded = keyList.flatMap((key) => (key.includes(' / ') ? key.split(' / ') : [key]))
  if (!expanded.length) {
    container.append(tag('span', '未分配', 'ck-unbound'))
    return
  }
  expanded.forEach((key, comboIdx) => {
    if (comboIdx) container.append(tag('span', ' / ', 'ck-or'))
    const combo = tag('span', '', 'ck-combo')
    const parts = splitKey(key)
    parts.forEach((part, idx) => {
      if (idx) combo.append(tag('span', '+', 'ck-plus'))
      combo.append(tag('kbd', part))
    })
    container.append(combo)
  })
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
    const titleWrap = tag('div', '', 'ck-title')
    titleWrap.innerHTML = brandIcon
    titleWrap.append(tag('h2', 'Codex 快捷键'))
    const customBadge = tag('span', '', 'ck-badge')
    customBadge.hidden = true
    titleWrap.append(customBadge)

    const headActions = tag('div', '', 'ck-head-actions')
    const resetBtn = button('恢复全部默认', () => save({}), '', 'ck-ghost-btn')
    const closeBtn = iconButton(icons.close, () => box.close(), '关闭', 'ck-icon-btn')
    headActions.append(resetBtn, closeBtn)
    head.append(titleWrap, headActions)

    const searchWrap = tag('label', '', 'ck-search')
    const searchIcon = tag('span', '', 'ck-search-icon')
    searchIcon.innerHTML = icons.search
    const filter = tag('input')
    filter.type = 'search'
    filter.placeholder = '搜索操作或组合键，例如 终端、Ctrl+K'
    filter.setAttribute('aria-label', '搜索快捷键')
    const clearBtn = iconButton(
      icons.close,
      () => {
        filter.value = ''
        render()
        filter.focus()
      },
      '清空搜索',
      'ck-search-clear',
    )
    clearBtn.hidden = true
    searchWrap.append(searchIcon, filter, clearBtn)

    const list = tag('div', '', 'ck-list')
    const foot = tag('div', '', 'ck-foot')
    const status = tag('div', '', 'ck-status')
    status.setAttribute('role', 'status')
    foot.append(status)

    let recording,
      saving = false
    const setStatus = (text, tone = 'neutral') => {
      status.textContent = text
      status.dataset.tone = tone
    }
    const save = async (next) => {
      if (saving) return
      recording = null
      saving = true
      try {
        bindings(next)
        configure(await api.storage.set({ bindings: next }))
        setStatus('按键设置已保存', 'ok')
      } catch (err) {
        const msg =
          err.message?.includes('已分配') || err.message?.includes('请使用')
            ? err.message
            : '保存失败，请检查宿主连接后重试。'
        setStatus(msg, 'error')
      } finally {
        saving = false
        render()
      }
    }
    const render = () => {
      clearBtn.hidden = !filter.value
      const overrideCount = Object.keys(overrides).length
      customBadge.hidden = !overrideCount
      if (overrideCount) customBadge.textContent = '已修改 ' + overrideCount
      resetBtn.disabled = saving || !overrideCount

      const query = filter.value.toLowerCase().replace(/\s/g, '')
      const grouped = new Map()
      const collect = (group, title, keyList, cmd) => {
        const searchable = (group + title + keyList.join('') + (cmd?.id ?? ''))
          .toLowerCase()
          .replace(/\s/g, '')
        if (!searchable.includes(query)) return
        if (!grouped.has(group)) grouped.set(group, [])
        grouped.get(group).push({ title, keyList, cmd })
      }
      for (const cmd of commands) {
        const labels = [...keys].filter(([, value]) => value === cmd).map(([key]) => key)
        collect(cmd.group, cmd.label, labels, cmd)
      }
      for (const [name, key] of nativeKeys) collect('由宿主处理', name, [key])
      for (const [name, key] of limitations) collect('当前宿主未提供对应操作', name, [key])

      const frag = document.createDocumentFragment()
      for (const [group, items] of grouped) {
        const sec = tag('section', '', 'ck-group')
        const h3 = tag('h3', group)
        h3.append(tag('small', String(items.length)))
        sec.append(h3)
        for (const { title, keyList, cmd } of items) {
          const changed = Boolean(cmd && Object.hasOwn(overrides, cmd.id))
          const isRec = Boolean(cmd && recording === cmd.id)
          const el = tag('div', '', 'ck-row')
          if (changed) el.dataset.changed = 'true'
          if (isRec) el.dataset.recording = 'true'
          if (!cmd || cmd.id === 'reference') el.dataset.readonly = 'true'

          const name = tag('span', '', 'ck-name')
          if (changed) {
            const dot = tag('i', '', 'ck-dot')
            dot.setAttribute('aria-hidden', 'true')
            name.append(dot)
          }
          name.append(tag('span', title, 'ck-label'))
          el.append(name)

          const right = tag('div', '', 'ck-controls')
          if (cmd && cmd.id !== 'reference') {
            if (changed) {
              right.append(
                button(
                  '还原',
                  () => {
                    const next = { ...overrides }
                    delete next[cmd.id]
                    save(next)
                  },
                  '还原' + title,
                  'ck-restore',
                ),
              )
            }
            const bind = button(
              '',
              () => {
                recording = cmd.id
                setStatus('按下新组合键，Backspace 取消分配，Esc 取消录制', 'active')
                render()
                list.querySelector('.ck-record')?.focus({ preventScroll: true })
              },
              '修改' + title,
              isRec ? 'ck-bind ck-record' : 'ck-bind',
            )
            if (isRec) bind.textContent = '请按组合键…'
            else fillCaps(bind, keyList)
            right.append(bind)
          } else {
            if (cmd?.id === 'reference') right.append(tag('span', '固定', 'ck-fixed'))
            const ro = tag('span', '', 'ck-ro')
            fillCaps(ro, keyList)
            right.append(ro)
          }
          el.append(right)
          sec.append(el)
        }
        frag.append(sec)
      }
      if (!grouped.size) {
        const empty = tag('div', '', 'ck-empty')
        empty.append(tag('p', '没有找到匹配的快捷键'))
        frag.append(empty)
      }
      list.replaceChildren(frag)
    }

    filter.oninput = render
    filter.onfocus = () => {
      if (recording) {
        recording = null
        setStatus('点击右侧按键修改 · Esc 关闭', 'neutral')
        render()
      }
    }
    setStatus('点击右侧按键修改 · 系统和浏览器保留键可能优先响应', 'neutral')
    box.append(head, searchWrap, list, foot)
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
          setStatus('已取消录制', 'neutral')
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
    const icon = tag('span', '', 'ck-find-icon')
    icon.innerHTML = icons.search
    const input = tag('input')
    input.placeholder = '在当前会话中查找'
    input.setAttribute('aria-label', input.placeholder)
    const count = tag('output')
    const sep = tag('span', '', 'ck-find-sep')
    sep.setAttribute('aria-hidden', 'true')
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
      icon,
      input,
      count,
      sep,
      iconButton(icons.up, () => move(-1), '上一个', 'ck-icon-btn'),
      iconButton(icons.down, () => move(1), '下一个', 'ck-icon-btn'),
      iconButton(icons.close, () => close(), '关闭查找', 'ck-icon-btn'),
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
