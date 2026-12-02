// OpenMAIC teaching controls in the component's sandboxed document.
window.addEventListener('message', event => {
  if (event.source !== parent || !event.data || typeof event.data !== 'object') return
  const { type, target, state, content } = event.data
  if (type === 'SET_WIDGET_STATE' && state && typeof state === 'object') {
    for (const [name, value] of Object.entries(state)) {
      const input = document.getElementById(name + '-slider')
      if (input instanceof HTMLInputElement && Number.isFinite(Number(value))) {
        input.value = String(value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }
    return
  }
  if (typeof target !== 'string') return
  let element
  try { element = document.querySelector(target) } catch { return }
  if (!element) return
  if (type === 'HIGHLIGHT_ELEMENT') {
    element.animate([{ outline: '3px solid currentColor' }, { outline: '3px solid transparent' }], { duration: 1200, iterations: 2 })
  } else if (type === 'REVEAL_ELEMENT') {
    element.hidden = false
    element.style.display = ''
    element.style.opacity = '1'
  } else if (type === 'ANNOTATE_ELEMENT' && typeof content === 'string') {
    const note = document.createElement('p')
    note.setAttribute('role', 'status')
    note.textContent = content
    element.after(note)
    setTimeout(() => note.remove(), 4000)
  }
})
