import type { PlantMind } from '../../types/plant'

export function MemoryPanel({ plant, onClose, onMinimize }: { plant: PlantMind; onClose: () => void; onMinimize: () => void }) {
  const events = [...plant.memories].reverse().slice(0, 12)
  return (
    <aside className="panel memory-panel">
      <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
      <p className="eyebrow">MORPHOLOGICAL MEMORY</p>
      <h2>{events.length} encoded events</h2>
      <div className="memory-list">
        {events.map((memory) => <article key={memory.id}><time>{new Date(memory.createdAt).toLocaleDateString()}</time><p>{memory.description}</p><span>{memory.kind}</span></article>)}
      </div>
    </aside>
  )
}
