import { useRef, useState, type DragEvent } from 'react'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { useVideoLayers } from '../../video/useVideoLayers'

const processControls = [
  ['distortion', 'Flow distortion'], ['chromaticShift', 'Chromatic split'], ['scanlines', 'Signal lines'], ['kaleidoscope', 'Kaleidoscope'], ['posterize', 'Posterize'],
] as const

export function VideoLabSection() {
  const snapshot = useVideoLayers()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const addFiles = (files: FileList | File[]) => videoLayerEngine.addFiles(Array.from(files))
  const drop = (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }
  return <section className="lab-section video-lab-section">
    <p className="eyebrow">VIDEO LAB · GPU COMPOSITOR</p>
    <div className={`video-drop-zone${dragging ? ' dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={drop}>
      <strong>{dragging ? 'RELEASE VIDEO LAYERS' : 'DROP VIDEO · MAX 4 LAYERS'}</strong>
      <small>MP4 · MOV · WEBM · OGV · decoded locally</small>
      <button onClick={() => input.current?.click()}>ADD VIDEO</button>
      <input ref={input} hidden multiple type="file" accept="video/*,.mp4,.m4v,.mov,.webm,.ogv" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = '' }} />
    </div>
    <div className="video-master-transport">
      <button onClick={() => void videoLayerEngine.playAll()} disabled={!snapshot.layers.length}>▶ ALL</button>
      <button onClick={() => videoLayerEngine.pauseAll()} disabled={!snapshot.layers.some((layer) => layer.playing)}>Ⅱ ALL</button>
      <button onClick={() => videoLayerEngine.clear()} disabled={!snapshot.layers.length}>CLEAR</button>
    </div>
    <div className="video-mode-grid">
      <label><span>COMPOSITE</span><select value={snapshot.compositeMode} onChange={(event) => videoLayerEngine.setCompositeMode(event.target.value as 'merged' | 'single')}><option value="merged">MERGED LAYERS</option><option value="single">SINGLE LAYER</option></select></label>
      <label className="video-switch"><input type="checkbox" checked={snapshot.synchronized} onChange={(event) => videoLayerEngine.setSynchronized(event.target.checked)} /><i /><span>PHASE SYNC</span></label>
      <label className="video-switch"><input type="checkbox" checked={snapshot.loop} onChange={(event) => videoLayerEngine.setLoop(event.target.checked)} /><i /><span>LOOP</span></label>
    </div>
    <div className="video-layer-list">
      {snapshot.layers.map((layer, index) => <article key={layer.id} className={`${snapshot.activeLayerId === layer.id ? 'active ' : ''}${layer.playing ? 'playing' : ''}`} onClick={() => videoLayerEngine.setActiveLayer(layer.id)}>
        <header><i /><b>{String(index + 1).padStart(2, '0')}</b><strong title={layer.name}>{layer.name}</strong><small>{layer.duration ? `${layer.duration.toFixed(1)}s` : 'LOADING'}</small></header>
        <div className="video-layer-actions"><button onClick={(event) => { event.stopPropagation(); void videoLayerEngine.playLayer(layer.id) }} disabled={layer.playing}>▶</button><button onClick={(event) => { event.stopPropagation(); videoLayerEngine.pauseLayer(layer.id) }} disabled={!layer.playing}>Ⅱ</button><button className={layer.visible ? 'active' : ''} onClick={(event) => { event.stopPropagation(); videoLayerEngine.updateLayer(layer.id, { visible: !layer.visible }) }}>{layer.visible ? 'VISIBLE' : 'HIDDEN'}</button><button onClick={(event) => { event.stopPropagation(); videoLayerEngine.removeLayer(layer.id) }}>×</button></div>
        <label><span>BLEND</span><select value={layer.blendMode} onClick={(event) => event.stopPropagation()} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { blendMode: event.target.value as 'normal' | 'screen' | 'add' })}><option value="normal">NORMAL</option><option value="screen">SCREEN</option><option value="add">ADD</option></select></label>
        <label><span>OPACITY</span><input type="range" min="0" max="1" step="0.01" value={layer.opacity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { opacity: Number(event.target.value) })} /><em>{layer.opacity.toFixed(2)}</em></label>
        <label><span>AUDIO REACTIVE</span><input type="range" min="0" max="2" step="0.01" value={layer.reactivity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { reactivity: Number(event.target.value) })} /><em>{layer.reactivity.toFixed(2)}</em></label>
        <label><span>RATE</span><input type="range" min="0.25" max="2" step="0.01" value={layer.playbackRate} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { playbackRate: Number(event.target.value) })} /><em>{layer.playbackRate.toFixed(2)}×</em></label>
      </article>)}
      {!snapshot.layers.length && <small className="empty-presets">Video layers are temporary, local, and separate from permanent plant biology.</small>}
    </div>
    <div className="video-processes"><p className="eyebrow">GENERATIVE VIDEO PROCESSES</p>{processControls.map(([key, label]) => <label key={key}><span>{label}</span><input type="range" min="0" max="1" step="0.01" value={snapshot.processes[key]} onChange={(event) => videoLayerEngine.setProcesses({ [key]: Number(event.target.value) })} /><em>{snapshot.processes[key].toFixed(2)}</em></label>)}</div>
    {snapshot.error && <p className="source-warning">{snapshot.error}</p>}
  </section>
}
