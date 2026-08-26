import { useRef, useState, type DragEvent } from 'react'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { useVideoLayers } from '../../video/useVideoLayers'
import { videoOutputRouter } from '../../video/VideoOutputRouter'
import { useVideoOutput } from '../../video/useVideoOutput'
import { ProgramPreviewCanvas, SourceVideoPreview } from './VideoPreviewCanvas'

const processControls = [
  ['distortion', 'Flow distortion'], ['chromaticShift', 'Chromatic split'], ['scanlines', 'Signal lines'], ['kaleidoscope', 'Kaleidoscope'], ['posterize', 'Posterize'],
] as const

export function VideoLabSection() {
  const snapshot = useVideoLayers()
  const output = useVideoOutput()
  const input = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const addFiles = (files: FileList | File[]) => videoLayerEngine.addFiles(Array.from(files))
  const drop = (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }
  const activeLayer = snapshot.layers.find((layer) => layer.id === snapshot.activeLayerId)
  return <section className="lab-section video-lab-section">
    <p className="eyebrow">VIDEO LAB · GPU COMPOSITOR</p>
    <div className="video-output-console">
      <figure><figcaption><span>PREVIEW · ACTIVE SOURCE</span><b>{activeLayer?.name ?? 'NO INPUT'}</b></figcaption>{activeLayer ? <SourceVideoPreview layerId={activeLayer.id} /> : <div className="video-monitor-empty">SELECT A VIDEO LAYER</div>}</figure>
      <figure className="program-monitor"><figcaption><span>PROGRAM · CLEAN OUTPUT</span><b>{output.programOpen ? 'LIVE' : output.canvasReady ? 'READY' : 'WAITING'}</b></figcaption><ProgramPreviewCanvas /></figure>
    </div>
    <div className="program-output-actions"><button className={output.programOpen ? 'active' : ''} disabled={!output.canvasReady} onClick={() => void (output.programOpen ? videoOutputRouter.closeProgram() : videoOutputRouter.openProgram())}>{output.programOpen ? '■ CLOSE PRODUCER OUTPUT' : '↗ OPEN PRODUCER OUTPUT'}</button><small>Move the clean window to an HDMI/USB display or capture interface · double-click for fullscreen</small></div>
    <div className={`video-drop-zone${dragging ? ' dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={drop}>
      <strong>{dragging ? 'RELEASE VISUAL LAYERS' : 'DROP VIDEO / GIF · MAX 4 LAYERS'}</strong>
      <small>MP4 · MOV · WEBM · OGV · GIF · decoded locally</small>
      <button onClick={() => input.current?.click()}>ADD VISUAL</button>
      <input ref={input} hidden multiple type="file" accept="video/*,image/gif,.mp4,.m4v,.mov,.webm,.ogv,.gif" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = '' }} />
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
        <SourceVideoPreview layerId={layer.id} className="video-layer-thumbnail" />
        <header><i /><b>{String(index + 1).padStart(2, '0')}</b><strong title={layer.name}>{layer.name}</strong><small>{layer.mediaKind === 'gif' ? 'GIF LOOP' : layer.duration ? `${layer.duration.toFixed(1)}s` : 'LOADING'}</small></header>
        <div className="video-layer-actions"><button onClick={(event) => { event.stopPropagation(); void videoLayerEngine.playLayer(layer.id) }} disabled={layer.playing}>▶</button><button onClick={(event) => { event.stopPropagation(); videoLayerEngine.pauseLayer(layer.id) }} disabled={!layer.playing}>Ⅱ</button><button className={layer.visible ? 'active' : ''} onClick={(event) => { event.stopPropagation(); videoLayerEngine.updateLayer(layer.id, { visible: !layer.visible }) }}>{layer.visible ? 'VISIBLE' : 'HIDDEN'}</button><button onClick={(event) => { event.stopPropagation(); videoLayerEngine.removeLayer(layer.id) }}>×</button></div>
        <label><span>BLEND</span><select value={layer.blendMode} onClick={(event) => event.stopPropagation()} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { blendMode: event.target.value as 'normal' | 'screen' | 'add' })}><option value="normal">NORMAL</option><option value="screen">SCREEN</option><option value="add">ADD</option></select></label>
        <label><span>OPACITY</span><input type="range" min="0" max="1" step="0.01" value={layer.opacity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { opacity: Number(event.target.value) })} /><em>{layer.opacity.toFixed(2)}</em></label>
        <label><span>AUDIO REACTIVE</span><input type="range" min="0" max="2" step="0.01" value={layer.reactivity} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { reactivity: Number(event.target.value) })} /><em>{layer.reactivity.toFixed(2)}</em></label>
        <label><span>RATE</span><input type="range" min="0.25" max="2" step="0.01" value={layer.playbackRate} disabled={layer.mediaKind === 'gif'} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { playbackRate: Number(event.target.value) })} /><em>{layer.mediaKind === 'gif' ? 'NATIVE' : `${layer.playbackRate.toFixed(2)}×`}</em></label>
      </article>)}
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
