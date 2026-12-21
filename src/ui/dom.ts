// The HUD tree lives for the entire session. Its dynamic children (sliders)
// are accessed directly and never cached by id.
const elements = new Map<string, HTMLElement>()
export function el(id: string): HTMLElement {
  const cached = elements.get(id)
  if (cached) return cached
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing HUD element #' + id)
  elements.set(id, node)
  return node
}

export function text(id: string, value: string) {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}
