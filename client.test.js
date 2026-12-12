import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8')
test('one initial scan; batch affected inputs only, ignore unrelated output and cancel on dispose', () => {
  let plugin, observe, scans = 0, frames = [], cancelled, stopped = false
  const cleanup = []
  const document = {
    createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, body: {},
    querySelectorAll: () => { scans++; return [] },
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: row => { plugin = row.factory() } }, addEventListener() {}, removeEventListener() {} }, document,
    MutationObserver: class { constructor(fn) { observe = fn } observe() {} disconnect() { stopped = true } },
    requestAnimationFrame: fn => frames.push(fn) - 1, cancelAnimationFrame: id => { cancelled = id },
  })
  plugin.apply({ effect: f => cleanup.push(f()), locale: { register: () => () => {}, subscribe: () => () => {}, bind: () => k => k } })
  let checks = 0
  const section = { isConnected: true, querySelector(s) { if (s === '.xterm textarea') checks++; return null } }
  const input = { nodeType: 1, matches: s => s === 'textarea', closest: () => section }
  const output = { nodeType: 1, matches: () => false }
  const change = (addedNodes, removedNodes = []) => ({ target: input, addedNodes, removedNodes })
  observe([change([output, { nodeType: 3 }])]); assert.equal(frames.length, 0)
  observe([change([{ ...output, childElementCount: 1, querySelectorAll: () => [section], closest: () => null }])])
  observe([change([input]), change([], [input])]); assert.equal(frames.length, 1)
  frames.shift()(); assert.equal(checks, 1); assert.equal(scans, 1)
  observe([change([], [input])]); section.isConnected = false; frames.shift()(); assert.equal(checks, 1)
  observe([change([input])]); cleanup.reverse().forEach(f => f())
  assert.equal(cancelled, 0); assert.equal(stopped, true)
})
