window.__ModuleLoader__.load({ id: 'dsh-plugin-terminal-esc', factory() {
  const ns = 'terminal-esc'
  const SECTION = '[data-sidebar-terminal]'
  const BUTTON = 'dsh-terminal-esc'
  const copy = {
    zh: { title: '向终端发送 Esc', label: 'Esc' },
    en: { title: 'Send Esc to the terminal', label: 'Esc' },
  }
  const css = `${SECTION}{position:relative}`
    + `.${BUTTON}{position:absolute;top:14px;right:20px;z-index:5;min-width:34px;height:22px;padding:0 7px;box-sizing:border-box;`
    + 'border:1px solid var(--dsw-alias-border-l2);border-radius:5px;background:var(--dsw-alias-bg-layer-1);'
    + 'color:var(--dsw-alias-label-secondary);font:600 11px/20px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;'
    + 'cursor:pointer;opacity:.55;transition:opacity .12s}'
    + `.${BUTTON}:hover,.${BUTTON}:focus-visible{opacity:1;color:var(--dsw-alias-label-primary)}`
    + `.${BUTTON}:active{transform:translateY(1px)}`

  /** xterm.js maps keydown keyCode 27 to ESC (0x1b); a synthetic event goes through its normal input path. */
  function sendEscape(textarea) {
    const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true, composed: true })
    Object.defineProperty(event, 'keyCode', { get: () => 27 })
    Object.defineProperty(event, 'which', { get: () => 27 })
    textarea.dispatchEvent(event)
  }
  const textareaOf = section => section.querySelector('.xterm textarea')

  return { inject: ['locale'], apply(ctx) {
    ctx.effect(() => ctx.locale.register(ns, copy))
    const t = ctx.locale.bind(ns)

    // macOS input methods report Esc / Ctrl+[ as keyCode 229, which xterm.js treats as composition and drops.
    ctx.effect(() => {
      const onKey = (event) => {
        if (event.keyCode !== 229 || event.isComposing) return
        const target = event.target
        if (!(target instanceof HTMLTextAreaElement) || target.closest('.xterm') === null || target.closest(SECTION) === null) return
        const esc = event.code === 'Escape' || event.key === 'Escape'
        const ctrlBracket = event.code === 'BracketLeft' && event.ctrlKey && !event.metaKey && !event.altKey
        if (!esc && !ctrlBracket) return
        event.preventDefault()
        event.stopImmediatePropagation()
        sendEscape(target)
      }
      window.addEventListener('keydown', onKey, true)
      return () => { window.removeEventListener('keydown', onKey, true) }
    })

    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.dshTerminalEsc = ''
      style.textContent = css
      document.head.append(style)
      const buttons = new Set()
      const label = (button) => {
        button.textContent = t('label')
        button.title = t('title')
        button.setAttribute('aria-label', t('title'))
      }
      const attach = (section) => {
        const existing = section.querySelector(`:scope > .${BUTTON}`)
        if (textareaOf(section) === null) { existing?.remove(); return }
        if (existing !== null) return
        const button = document.createElement('button')
        button.type = 'button'
        button.className = BUTTON
        label(button)
        // Keep focus in the terminal so the next keystroke still reaches it.
        button.addEventListener('mousedown', (event) => { event.preventDefault() })
        button.addEventListener('click', () => {
          const textarea = textareaOf(section)
          if (textarea === null) return
          textarea.focus()
          sendEscape(textarea)
        })
        section.append(button)
        buttons.add(button)
      }
      const dirty = new Set()
      let frame = null
      const flush = () => {
        frame = null
        for (const section of dirty) if (section.isConnected) attach(section)
        dirty.clear()
      }
      const observer = new MutationObserver(records => {
        let removed = false
        for (const { target, addedNodes, removedNodes } of records) {
          // Text streaming in chat and xterm row redraws don't change the input.
          for (const node of addedNodes) {
            if (node.nodeType !== 1) continue
            if (node.matches(SECTION)) dirty.add(node)
            if (node.childElementCount) for (const section of node.querySelectorAll(SECTION)) dirty.add(section)
            if (node.matches('textarea') || node.childElementCount) {
              const section = node.closest(SECTION)
              if (section && (node.matches('textarea') || node.querySelector('textarea'))) dirty.add(section)
            }
          }
          for (const node of removedNodes) {
            if (node.nodeType !== 1) continue
            removed = true
            const section = target.closest(SECTION)
            if (section && (buttons.has(node) || node.matches('textarea') || node.querySelector('textarea'))) dirty.add(section)
          }
        }
        if (removed) for (const button of buttons) if (!button.isConnected) {
          buttons.delete(button)
          button.remove() // A detached subtree may later be mounted again.
        }
        if (dirty.size && frame === null) frame = requestAnimationFrame(flush)
      })
      observer.observe(document.body, { childList: true, subtree: true })
      const unsubscribe = ctx.locale.subscribe(() => { for (const button of buttons) label(button) })
      for (const section of document.querySelectorAll(SECTION)) attach(section)
      return () => {
        observer.disconnect()
        if (frame !== null) cancelAnimationFrame(frame)
        dirty.clear()
        unsubscribe()
        for (const button of buttons) button.remove()
        buttons.clear()
        style.remove()
      }
    })
  } }
} })
