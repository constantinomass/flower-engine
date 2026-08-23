import { useEffect } from 'react'

export function useFloatingPanels() {
  useEffect(() => {
    let panel: HTMLElement | undefined
    let offsetX = 0
    let offsetY = 0

    const move = (event: PointerEvent) => {
      if (!panel) return
      const left = Math.max(76, Math.min(window.innerWidth - 90, event.clientX - offsetX))
      const top = Math.max(84, Math.min(window.innerHeight - 52, event.clientY - offsetY))
      panel.style.left = `${left}px`
      panel.style.top = `${top}px`
      panel.style.right = 'auto'
      panel.style.bottom = 'auto'
    }
    const release = () => {
      panel?.classList.remove('dragging')
      panel = undefined
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
    }
    const start = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement) || !target.matches('.panel > .eyebrow:first-of-type')) return
      const candidate = target.closest<HTMLElement>('.panel')
      if (!candidate) return
      const bounds = candidate.getBoundingClientRect()
      panel = candidate
      offsetX = event.clientX - bounds.left
      offsetY = event.clientY - bounds.top
      candidate.style.width = `${bounds.width}px`
      candidate.style.height = `${bounds.height}px`
      candidate.classList.add('dragging')
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', release)
      event.preventDefault()
    }
    document.addEventListener('pointerdown', start)
    return () => { document.removeEventListener('pointerdown', start); release() }
  }, [])
}
