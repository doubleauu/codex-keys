import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bindings, chord, commands, validBinding } from '../web/bindings.mjs'
import { adjacent } from '../web/index.mjs'

test('package declares Web and independent management entries with local styles', () => {
  const mf = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)))
  assert.equal(mf.manifestVersion, 2)
  assert.equal(mf.backend, undefined)
  const icon = readFileSync(new URL('../' + mf.icon, import.meta.url))
  assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.ok(icon.length <= 128 * 1024)
  for (const surface of [mf.web, mf.page]) {
    assert.equal(surface.apiVersion, 1)
    for (const field of ['entry', 'style'])
      assert.ok(readFileSync(new URL('../' + surface[field], import.meta.url)).length)
  }
})

test('unique commands and non-overlapping defaults', () => {
  assert.equal(new Set(commands.map((c) => c.id)).size, commands.length)
  assert.equal(bindings().size, commands.flatMap((c) => c.keys).length)
  assert.equal(bindings().get('Ctrl+Alt+A').id, 'attention')
  assert.equal(bindings().get('Ctrl+Shift+A').command, 'session.archive')
  for (const key of ['Enter', 'Escape', 'Ctrl+LATER', 'ArrowUp', 'Ctrl+V', 'Ctrl+C'])
    assert.equal(bindings().has(key), false)
})

test('shifted punctuation, number keys and modifiers', () => {
  for (const [code, mods, want] of [
    ['BracketLeft', { ctrlKey: true, shiftKey: true }, 'Ctrl+Shift+['],
    ['Comma', { ctrlKey: true }, 'Ctrl+,'],
    ['Digit6', { altKey: true, ctrlKey: true }, 'Ctrl+Alt+6'],
    ['KeyO', { shiftKey: true, altKey: true, ctrlKey: true }, 'Ctrl+Alt+Shift+O'],
    ['ShiftRight', { shiftKey: true }, ''],
    ['F3', { shiftKey: true }, 'Shift+F3'],
  ])
    assert.equal(chord({ code, ...mods }), want)
})

test('do not handle IME, AltGr, dead keys or consumed events', () => {
  for (const guard of [
    { isComposing: true },
    { keyCode: 229 },
    { getModifierState: (name) => name === 'AltGraph' },
    { key: 'Dead' },
    { key: 'Process' },
    { defaultPrevented: true },
  ]) {
    assert.equal(chord({ code: 'KeyA', ctrlKey: true, altKey: true, ...guard }), '')
  }
})

test('remapping replaces aliases, allows unbinding, protects help and rejects conflicts', () => {
  assert.throws(() => bindings({ archive: 'Ctrl+K' }))
  assert.throws(() => bindings({ search: 'Ctrl+/' }))
  assert.throws(() => bindings({ search: 'Enter' }))
  assert.equal(validBinding('Ctrl+V'), false)
  const map = bindings({ palette: 'Ctrl+Shift+H', search: 'Ctrl+K', archive: '', reference: '' })
  assert.equal(map.get('Ctrl+K').id, 'search')
  assert.equal(map.get('Ctrl+Shift+H').id, 'palette')
  assert.equal(map.has('Ctrl+Shift+P'), false)
  assert.equal(map.has('Ctrl+Shift+A'), false)
  assert.equal(map.get('Ctrl+/').id, 'reference')
})

test('wrap navigation with missing, first and last selections', () => {
  assert.equal(adjacent([], null, 1), undefined)
  assert.equal(adjacent([1, 2], 1, -1), 2)
  assert.equal(adjacent([1, 2], 2, 1), 1)
  assert.equal(adjacent([1, 2], null, -1), 2)
  assert.equal(adjacent([1, 2], null, 1), 1)
})
