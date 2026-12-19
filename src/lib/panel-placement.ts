// Decide si un panel desplegable (calendario, lista) se abre hacia arriba o hacia abajo.
// Puro del lado del navegador: se llama al abrir, con el botón que lo dispara.

function clippingTop(el: HTMLElement): number {
  // Un contenedor con overflow oculto, recortado o con scroll corta lo que se sale
  // por arriba. Si el panel no cabe ahí dentro, se vería cortado.
  let top = 0
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY !== "visible") top = Math.max(top, node.getBoundingClientRect().top)
  }
  return top
}

/**
 * Abre hacia arriba solo si abajo no cabe y arriba sí cabe entera dentro de lo visible.
 * Si no cabe en ningún lado, abre hacia abajo: la página (o el modal) se desplaza hasta él.
 */
export function shouldOpenUp(trigger: HTMLElement, panelHeight: number): boolean {
  const rect = trigger.getBoundingClientRect()
  const below = window.innerHeight - rect.bottom
  const above = rect.top - clippingTop(trigger)
  return below < panelHeight && above >= panelHeight
}
