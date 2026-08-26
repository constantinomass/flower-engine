import { useRef, useState, type DragEvent } from 'react'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { useVideoLayers } from '../../video/useVideoLayers'
import { videoOutputRouter } from '../../video/VideoOutputRouter'
import { useVideoOutput } from '../../video/useVideoOutput'
import { LayerMediaBox, ProgramPreviewCanvas, SourceVideoPreview, VideoMixPreviewCanvas } from './VideoPreviewCanvas'
import type { VideoBlendMode } from '../../types/video'

const processControls = [
  ['distortion', 'Flow distortion'], ['chromaticShift', 'Chromatic split'], ['scanlines', 'Signal lines'], ['kaleidoscope', 'Kaleidoscope'], ['posterize', 'Posterize'],
] as const

function EyeIcon({ open }: { open: boolean }) {
  return <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1.5 8S5.3 2.2 12 2.2 22.5 8 22.5 8 18.7 13.8 12 13.8 1.5 8 1.5 8Z" /><circle cx="12" cy="8" r="2.8" />{!open && <path className="eye-slash" d="M3 1.5 21 14.5" />}</svg>
}

export function VideoLabSection() {
  const snapshot = useVideoLayers()
  const output = useVideoOutput()
  const input = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const addFiles = (files: FileList | File[]) => videoLayerEngine.addFiles(Array.from(files))
  const drop = (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }
  const activeLayer = snapshot.layers.find((layer) => layer.id === snapshot.activeLayerId)
  const mixedLayers = snapshot.layers.filter((layer) => layer.visible && layer.outputEnabled && (snapshot.compositeMode === 'merged' || layer.id === snapshot.activeLayerId))
  const mixIsPlaying = mixedLayers.some((layer) => layer.playing)
  const mixIsPaused = mixedLayers.some((layer) => !layer.playing)
  const mixStatus = !mixedLayers.length ? 'NO ROUTE' : mixIsPlaying && mixIsPaused ? 'PARTIAL' : mixIsPlaying ? 'PLAYING' : 'PAUSED'
  const displayLayers = [...snapshot.layers].reverse()
  return <section className="lab-section video-lab-section">
    <p className="eyebrow">VIDEO LAB · LIVE MODULE MIXER</p>
    <div className="video-output-console">
      <figure><figcaption><span>PREVIEW · ACTIVE SOURCE</span><b>{activeLayer?.name ?? 'NO INPUT'}</b></figcaption>{activeLayer ? <SourceVideoPreview layerId={activeLayer.id} /> : <div className="video-monitor-empty">SELECT A VIDEO LAYER</div>}</figure>
      <figure className="mix-monitor"><figcaption><span>VIDEO MIX · LIVE BUS</span><b>{mixedLayers.length ? `${mixedLayers.length} MODULES · ${mixStatus}` : mixStatus}</b></figcaption><VideoMixPreviewCanvas /></figure>
      <figure className="program-monitor"><figcaption><span>MAIN PREVIEW · PRODUCER FEED</span><b>{output.canvasReady ? `${output.programOpen ? 'LIVE' : 'READY'} · ${mixStatus}` : 'WAITING'}</b></figcaption><ProgramPreviewCanvas /></figure>
    </div>
    <div className="video-routing-actions"><button disabled={!activeLayer} onClick={() => videoLayerEngine.takeActiveToOutput()}>SEND ACTIVE → MAIN + PRODUCER</button><button disabled={!snapshot.layers.some((layer) => layer.visible)} onClick={() => videoLayerEngine.sendVisibleToOutput()}>SEND VISIBLE → MAIN + PRODUCER</button><button disabled={!snapshot.layers.some((layer) => layer.outputEnabled)} onClick={() => videoLayerEngine.clearOutput()}>CLEAR MAIN + PRODUCER</button><button className={output.programOpen ? 'active' : ''} disabled={!output.canvasReady} onClick={() => void (output.programOpen ? videoOutputRouter.closeProgram() : videoOutputRouter.openProgram())}>{output.programOpen ? '■ CLOSE PRODUCER' : '↗ OPEN PRODUCER'}</button></div>
    <div className="program-output-actions"><small>{snapshot.layers.filter((layer) => layer.outputEnabled && layer.visible).length} LAYERS SENT · Main preview and producer window share the same clean routed canvas · HDMI/USB fullscreen ready</small></div>
    <div className={`video-drop-zone${dragging ? ' dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={drop}>
      <strong>{dragging ? 'RELEASE VISUAL LAYERS' : 'DROP VIDEO / GIF · MAX 4 LAYERS'}</strong>
      <small>MP4 · MOV · WEBM · OGV · GIF · decoded locally</small>
      <button onClick={() => input.current?.click()}>ADD VISUAL</button>
      <input ref={input} hidden multiple type="file" accept="video/*,image/gif,.mp4,.m4v,.mov,.webm,.ogv,.gif" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = '' }} />
    </div>
    <div className="video-master-transport">
      <button className={mixIsPlaying ? 'active' : ''} onClick={() => void videoLayerEngine.playOutput()} disabled={!mixedLayers.length || !mixIsPaused}>▶ PLAY MAIN MIX</button>
      <button className={mixedLayers.length && !mixIsPlaying ? 'active' : ''} onClick={() => videoLayerEngine.pauseOutput()} disabled={!mixIsPlaying}>Ⅱ PAUSE MAIN MIX</button>
      <button onClick={() => videoLayerEngine.clear()} disabled={!snapshot.layers.length}>CLEAR SOURCES</button>
    </div>
    <div className="video-mode-grid">
      <label><span>COMPOSITE</span><select value={snapshot.compositeMode} onChange={(event) => videoLayerEngine.setCompositeMode(event.target.value as 'merged' | 'single')}><option value="merged">MERGED LAYERS</option><option value="single">SINGLE LAYER</option></select></label>
      <label className="video-switch"><input type="checkbox" checked={snapshot.autoPreview} onChange={(event) => videoLayerEngine.setAutoPreview(event.target.checked)} /><i /><span>AUTO PREVIEW</span></label>
      <label className="video-switch"><input type="checkbox" checked={snapshot.synchronized} onChange={(event) => videoLayerEngine.setSynchronized(event.target.checked)} /><i /><span>PHASE SYNC</span></label>
      <label className="video-switch"><input type="checkbox" checked={snapshot.loop} onChange={(event) => videoLayerEngine.setLoop(event.target.checked)} /><i /><span>LOOP</span></label>
    </div>
    <div className="video-layer-list">
      <div className="video-mixer-heading"><strong>VIDEO MODULE MIXER</strong><small>TOP LAYER FIRST · MODULES → LIVE BUS → PLANT BACKGROUND</small></div>
      {displayLayers.map((layer, index) => {
        const stackIndex = snapshot.layers.findIndex((entry) => entry.id === layer.id)
        return <article key={layer.id} className={`${snapshot.activeLayerId === layer.id ? 'active ' : ''}${layer.playing ? 'playing ' : ''}${layer.visible ? '' : 'layer-hidden'}`} onClick={() => videoLayerEngine.setActiveLayer(layer.id)}>
        <LayerMediaBox layerId={layer.id} />
        <header><i /><b>{String(displayLayers.length - index).padStart(2, '0')}</b><strong title={layer.name}>{layer.name}</strong><small>{layer.mediaKind === 'gif' ? 'GIF LOOP' : layer.duration ? `${layer.duration.toFixed(1)}s` : 'LOADING'}</small></header>
        <div className="video-layer-actions"><button title="Play layer" onClick={(event) => { event.stopPropagation(); void videoLayerEngine.playLayer(layer.id) }} disabled={layer.playing}>▶</button><button title="Pause layer" onClick={(event) => { event.stopPropagation(); videoLayerEngine.pauseLayer(layer.id) }} disabled={!layer.playing}>Ⅱ</button><button className={`layer-eye${layer.visible ? ' active' : ''}`} title={layer.visible ? 'Hide layer' : 'Show layer'} aria-label={layer.visible ? 'Hide layer' : 'Show layer'} onClick={(event) => { event.stopPropagation(); videoLayerEngine.updateLayer(layer.id, { visible: !layer.visible }) }}><EyeIcon open={layer.visible} /></button><button className={`output-send${layer.outputEnabled ? ' active' : ''}`} title={layer.outputEnabled ? 'Remove from Main and Producer' : 'Send to Main and Producer'} onClick={(event) => { event.stopPropagation(); videoLayerEngine.routeLayer(layer.id, !layer.outputEnabled) }}>{layer.outputEnabled ? 'OUT ✓' : 'SEND'}</button><button title="Move layer up" disabled={stackIndex === snapshot.layers.length - 1} onClick={(event) => { event.stopPropagation(); videoLayerEngine.moveLayer(layer.id, 'up') }}>↑</button><button title="Move layer down" disabled={stackIndex === 0} onClick={(event) => { event.stopPropagation(); videoLayerEngine.moveLayer(layer.id, 'down') }}>↓</button><button title="Delete layer" onClick={(event) => { event.stopPropagation(); videoLayerEngine.removeLayer(layer.id) }}>×</button></div>
        <label><span>BLEND MODE</span><select value={layer.blendMode} onClick={(event) => event.stopPropagation()} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { blendMode: event.target.value as VideoBlendMode })}><option value="normal">NORMAL</option><option value="multiply">MULTIPLY</option><option value="screen">SCREEN</option><option value="add">LINEAR DODGE / ADD</option><option value="subtract">SUBTRACT</option><option value="darken">DARKEN</option><option value="lighten">LIGHTEN</option><option value="exclusion">EXCLUSION</option></select></label>
        <label><span>OPACITY</span><input type="range" min="0" max="1" step="0.01" value={layer.opacity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { opacity: Number(event.target.value) })} /><em>{layer.opacity.toFixed(2)}</em></label>
        <label><span>AUDIO REACTIVE</span><input type="range" min="0" max="2" step="0.01" value={layer.reactivity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { reactivity: Number(event.target.value) })} /><em>{layer.reactivity.toFixed(2)}</em></label>
        <label><span>RATE</span><input type="range" min="0.25" max="2" step="0.01" value={layer.playbackRate} disabled={layer.mediaKind === 'gif'} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { playbackRate: Number(event.target.value) })} /><em>{layer.mediaKind === 'gif' ? 'NATIVE' : `${layer.playbackRate.toFixed(2)}×`}</em></label>
      </article>})}
      {!snapshot.layers.length && <small className="empty-presets">Video layers are temporary, local, and separate from permanent plant biology.</small>}
    </div>
    <div className="plant-screen-controls">
      <div className="plant-screen-heading"><div><p className="eyebrow">PLANT MINI-SCREENS</p><small>Optional flower displays · maximum 8 · one shared GPU batch</small></div><label className="video-switch"><input type="checkbox" checked={snapshot.plantScreens.enabled} onChange={(event) => videoLayerEngine.setPlantScreens({ enabled: event.target.checked })} /><i /><span>{snapshot.plantScreens.enabled ? 'ENABLED' : 'OFF'}</span></label></div>
      <div className="plant-screen-grid">
        <label><span>CONTENT</span><select value={snapshot.plantScreens.content} onChange={(event) => videoLayerEngine.setPlantScreens({ content: event.target.value as 'video' | 'image' | 'audio' | 'data' })}><option value="video">VIDEO LAYER</option><option value="image">IMAGE / STILL</option><option value="audio">AUDIO SIGNAL</option><option value="data">PLANT DATA</option></select></label>
        <label><span>SCREENS</span><input type="range" min="1" max="8" step="1" value={snapshot.plantScreens.count} onChange={(event) => videoLayerEngine.setPlantScreens({ count: Number(event.target.value) })} /><em>{snapshot.plantScreens.count}</em></label>
        <label><span>REACTIVITY</span><input type="range" min="0" max="2" step="0.05" value={snapshot.plantScreens.reactivity} onChange={(event) => videoLayerEngine.setPlantScreens({ reactivity: Number(event.target.value) })} /><em>{snapshot.plantScreens.reactivity.toFixed(2)}</em></label>
      </div>
      {snapshot.plantScreens.content === 'video' && <label className="plant-screen-source"><span>DESIGNATED VIDEO</span><select value={snapshot.plantScreens.videoLayerId ?? snapshot.activeLayerId ?? ''} onChange={(event) => videoLayerEngine.setPlantScreens({ videoLayerId: event.target.value })}><option value="">NO VIDEO</option>{snapshot.layers.map((layer) => <option key={layer.id} value={layer.id}>{layer.name}</option>)}</select></label>}
      {snapshot.plantScreens.content === 'image' && <div className="plant-screen-image-source"><label><span>DESIGNATED IMAGE</span><select value={snapshot.plantScreens.imageId ?? ''} onChange={(event) => videoLayerEngine.setPlantScreens({ imageId: event.target.value })}><option value="">NO IMAGE</option>{snapshot.screenImages.map((image) => <option key={image.id} value={image.id}>{image.name}</option>)}</select></label><button onClick={() => imageInput.current?.click()}>ADD IMAGE</button><input ref={imageInput} hidden multiple type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={(event) => { if (event.target.files) videoLayerEngine.addScreenImages(Array.from(event.target.files)); event.target.value = '' }} /></div>}
    </div>
    <div className="video-processes"><p className="eyebrow">GENERATIVE VIDEO PROCESSES</p>{processControls.map(([key, label]) => <label key={key}><span>{label}</span><input type="range" min="0" max="1" step="0.01" value={snapshot.processes[key]} onChange={(event) => videoLayerEngine.setProcesses({ [key]: Number(event.target.value) })} /><em>{snapshot.processes[key].toFixed(2)}</em></label>)}</div>
    {snapshot.error && <p className="source-warning">{snapshot.error}</p>}
    {output.error && <p className="source-warning">{output.error}</p>}
  </section>
}
