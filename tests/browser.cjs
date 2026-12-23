// Browser-level contract fixture, no CodexHost data, network or account required.
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const p = await browser.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/*', (route) => {
      const file = new URL(route.request().url()).pathname.slice(1)
      if (['web/ui.mjs', 'web/index.mjs', 'web/bindings.mjs', 'page/index.mjs'].includes(file))
        return route.fulfill({
          body: fs.readFileSync(path.join(__dirname, '..', file)),
          contentType: 'text/javascript',
        })
      if (file) return route.abort()
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><meta charset=utf-8>
        <div data-cx-region="sidebar">
          <span aria-hidden="true">Decoration</span>
          <div role="treeitem" data-thread-depth="0" data-row-key="session:a" aria-selected="true">
            A<span data-row-actions><button aria-haspopup="menu">Actions</button><button aria-label="置顶会话">Pin</button></span>
          </div>
          <div role="treeitem" data-thread-depth="0" data-row-key="session:b">B</div>
        </div>
        <main data-conversation-variant="main">
          <div data-conversation-scroll><p>Demo alpha AlPhA</p><p>beta.*</p></div>
          <div contenteditable="true" data-composer-input></div>
        </main>
        <div class=xterm><textarea></textarea></div>
        <div role="dialog" hidden>Other modal</div>
      `,
      })
    })
    await p.goto('https://fixture.test/')
    await p.evaluate(async () => {
      const { activate } = await import('/web/index.mjs')
      const { mount } = await import('/page/index.mjs')
      let settings = {}
      const subscribers = new Set()
      const storage = {
        get: async () => settings,
        onChange(fn) {
          subscribers.add(fn)
          return () => subscribers.delete(fn)
        },
        async set(next) {
          if (window.offline) throw new Error('offline')
          settings = next
          for (const fn of subscribers) fn(settings)
          return settings
        },
      }
      const surface = document.createElement('div')
      document.body.append(surface)
      const shadow = surface.attachShadow({ mode: 'open' })
      const pageController = new AbortController()
      const unmount = mount(shadow, { storage, signal: pageController.signal })
      window.closePage = () => {
        pageController.abort()
        unmount()
        return subscribers.size
      }
      const controller = new AbortController()
      let notify
      window.trace = []
      const current = { id: 'a', isBlank: false, cwd: 'D:/demo' }
      const stop = activate({
        signal: controller.signal,
        session: {
          getActive: () => current,
          onChange: (fn) => {
            notify = fn
          },
        },
        storage,
        dom: {
          mount: (root) => {
            const container = document.createElement('div')
            root.append(container)
            return { container, dispose: () => container.remove() }
          },
        },
        navigate: { openThread: async (id) => trace.push('open:' + id) },
      })
      window.dispose = () => {
        controller.abort()
        stop()
      }
      window.addEventListener('codexhost:menu-command', (e) => trace.push(e.detail.command))
      document.querySelector('[aria-label="置顶会话"]').onclick = (e) => {
        e.stopPropagation()
        trace.push('pin')
      }
      document.querySelector('[aria-haspopup]').onclick = (e) => {
        e.stopPropagation()
        e.target.ariaExpanded = 'true'
        const menu = document.createElement('div')
        menu.setAttribute('role', 'menu')
        menu.innerHTML =
          '<span aria-hidden="true">Ignore</span><button role="menuitem">标记为未读</button>'
        menu.querySelector('button').onclick = () => {
          trace.push('unread')
          menu.remove()
        }
        document.body.append(menu)
      }
      const rows = document.querySelectorAll('[role=treeitem]')
      for (const row of rows)
        row.onclick = () => {
          for (const r of rows) r.ariaSelected = String(r === row)
          current.id = row.dataset.rowKey.split(':')[1]
          notify(current)
          trace.push(current.id)
        }
    })
    const key = (k) => p.keyboard.press(k)
    const trace = () => p.evaluate(() => window.trace)
    await p.locator('[data-composer-input]').focus()
    await key('Control+Alt+p')
    await key('Control+Shift+u')
    await key('Control+Shift+a')
    await key('Control+Alt+r')
    assert.deepEqual(await trace(), ['pin', 'unread', 'session.archive', 'session.rename'])
    await key('Control+2')
    await key('Control+Alt+1')
    await key('Control+Shift+[')
    assert.deepEqual((await trace()).slice(-3), ['b', 'open:a', 'a'])
    await key('Control+f')
    const input = p.locator('.ck-find input')
    await input.fill('alpha')
    const count = () => p.locator('.ck-find output').textContent()
    assert.equal(await count(), '1 / 2')
    await key('Control+g')
    assert.equal(await count(), '2 / 2')
    await key('Shift+F3')
    assert.equal(await count(), '1 / 2')
    await input.fill('.*')
    assert.equal(await count(), '1 / 1')
    await key('Escape')
    assert.equal(await p.evaluate(() => CSS.highlights.size), 0)
    const before = await trace()
    await p.locator('textarea').focus()
    await key('Control+k')
    await key('Control+l')
    await p.locator('[data-composer-input]').focus()
    await p.locator('[role=dialog]').evaluate((el) => (el.hidden = false))
    await key('Control+Shift+a')
    await key('Enter')
    await key('Escape')
    assert.deepEqual(await trace(), before)
    await p.locator('[role=dialog]').evaluate((el) => (el.hidden = true))
    const filter = p.locator('.ckp-filter')
    await filter.selectOption('empty')
    assert.equal(await p.locator('.ckp-row').count(), 1)
    await p.locator('.ckp-edit').click()
    await key('Control+Shift+a')
    assert.match(await p.locator('.ckp-feedback').innerText(), /归档/)
    assert.equal(await p.locator('.ckp-primary').isDisabled(), true)
    assert.deepEqual(await trace(), before)
    await key('Control+Shift+h')
    await p.evaluate(() => (window.offline = true))
    await p.locator('.ckp-primary').click()
    assert.match(await p.locator('.ckp-feedback').innerText(), /保存失败/)
    await p.evaluate(() => (window.offline = false))
    await p.locator('.ckp-primary').click()
    await filter.selectOption('custom')
    assert.equal(await p.locator('.ckp-row').count(), 1)
    await key('Control+/')
    assert.equal(await p.locator('.ck-row [aria-label="修改搜索会话"]').innerText(), 'Ctrl+Shift+H')
    await p.locator('.ck-row [aria-label="修改搜索会话"]').click()
    await key('Control+Shift+y')
    await key('Escape')
    assert.equal(await p.locator('.ckp-row kbd').last().innerText(), 'Y')
    await p.locator('.ckp-reset').click()
    await key('Escape')
    assert.equal(await p.locator('.ckp-row').count(), 1)
    await p.locator('.ckp-reset').click()
    await p.locator('.ckp-primary').click()
    assert.equal(await p.locator('.ckp-row').count(), 0)
    assert.equal(await p.evaluate(() => window.closePage()), 1)
    assert.equal(await p.locator('.ckp').count(), 0)
    await p.locator('[data-composer-input]').focus()
    await key('Control+/')
    await p.locator('[aria-label="修改搜索会话"]').click()
    await key('Control+k')
    assert.match(await p.locator('.ck-status').innerText(), /已分配/)
    await key('Escape')
    await key('Control+f')
    await input.fill('demo')
    await p.evaluate(() => window.dispose())
    await key('Control+Shift+a')
    assert.equal(await p.locator('.ck-find,.ck-keys,.ck-toast').count(), 0)
    assert.equal(await p.evaluate(() => CSS.highlights.size), 0)
    assert.deepEqual(await trace(), before)
    assert.deepEqual(errors, [])
    console.log('Browser fixture passed')
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
