import { useRef, useState, type DragEvent, type MouseEvent } from 'react'
import type { VideoBlendMode, VideoProcessSettings } from '../../types/video'
import { videoLayerEngine } from '../../video/VideoLayerEngine'
import { videoOutputRouter } from '../../video/VideoOutputRouter'
import { useVideoLayers } from '../../video/useVideoLayers'
import { useVideoOutput } from '../../video/useVideoOutput'
import { LayerMediaBox, ProgramPreviewCanvas, SourceVideoPreview, VideoMixPreviewCanvas } from './VideoPreviewCanvas'

interface ProcessControl {
  key: keyof VideoProcessSettings
  label: string
  min: number
  max: number
}

const effectRacks: Array<{ name: string; description: string; controls: ProcessControl[] }> = [
  { name: 'FORM', description: 'Reshape the moving image', controls: [
    { key: 'distortion', label: 'Flow', min: 0, max: 1 }, { key: 'mirror', label: 'Mirror', min: 0, max: 1 }, { key: 'kaleidoscope', label: 'Radial fold', min: 0, max: 1 },
  ] },
  { name: 'SIGNAL', description: 'Break the image structure', controls: [
    { key: 'pixelation', label: 'Pixel field', min: 0, max: 1 }, { key: 'posterize', label: 'Colour steps', min: 0, max: 1 }, { key: 'scanlines', label: 'Signal lines', min: 0, max: 1 },
  ] },
  { name: 'COLOUR', description: 'Rebuild chromatic character', controls: [
    { key: 'chromaticShift', label: 'Spectral split', min: 0, max: 1 }, { key: 'contrast', label: 'Contrast', min: 0.5, max: 2 }, { key: 'saturation', label: 'Colour density', min: 0, max: 2 }, { key: 'invert', label: 'Negative', min: 0, max: 1 },
  ] },
]

const looks: Record<string, VideoProcessSettings> = {
  clean: { distortion: 0, chromaticShift: 0, scanlines: 0, kaleidoscope: 0, posterize: 0, pixelation: 0, mirror: 0, contrast: 1, saturation: 1, invert: 0 },
  spectral: { distortion: 0.18, chromaticShift: 0.72, scanlines: 0.08, kaleidoscope: 0.14, posterize: 0, pixelation: 0, mirror: 0.18, contrast: 1.18, saturation: 1.45, invert: 0 },
  fracture: { distortion: 0.54, chromaticShift: 0.28, scanlines: 0.16, kaleidoscope: 0.82, posterize: 0.16, pixelation: 0.08, mirror: 0.48, contrast: 1.3, saturation: 1.16, invert: 0 },
  signal: { distortion: 0.31, chromaticShift: 0.18, scanlines: 0.88, kaleidoscope: 0, posterize: 0.42, pixelation: 0.35, mirror: 0, contrast: 1.58, saturation: 0.58, invert: 0.06 },
  alien: { distortion: 0.34, chromaticShift: 0.46, scanlines: 0.14, kaleidoscope: 0.36, posterize: 0.08, pixelation: 0.03, mirror: 0.66, contrast: 1.42, saturation: 1.7, invert: 0.18 },
}

const blendModes: Array<[VideoBlendMode, string]> = [
  ['normal', 'Normal'], ['screen', 'Screen / Light'], ['add', 'Add / Energy'], ['multiply', 'Multiply / Shadow'],
  ['lighten', 'Lighten'], ['darken', 'Darken'], ['exclusion', 'Exclusion'], ['subtract', 'Difference'],
]

const stop = (event: MouseEvent<HTMLElement>) => event.stopPropagation()

export function VideoLabSection() {
  const snapshot = useVideoLayers()
  const output = useVideoOutput()
  const input = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const addFiles = (files: FileList | File[]) => videoLayerEngine.addFiles(Array.from(files))
  const drop = (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }
  const activeLayer = snapshot.layers.find((layer) => layer.id === snapshot.activeLayerId)
  const mixedLayers = snapshot.layers.filter((layer) => layer.mixEnabled && (snapshot.compositeMode === 'merged' || layer.id === snapshot.activeLayerId))
  const mixIsPlaying = mixedLayers.some((layer) => layer.playing)
  const mixHasPaused = mixedLayers.some((layer) => !layer.playing)
  const mixStatus = !mixedLayers.length ? 'EMPTY' : mixIsPlaying && mixHasPaused ? 'PARTIAL' : mixIsPlaying ? 'PLAYING' : 'HELD'
  const displayLayers = [...snapshot.layers].reverse()
  const setProcess = (key: keyof VideoProcessSettings, value: number) => videoLayerEngine.setProcesses({ [key]: value } as Partial<VideoProcessSettings>)

  return <section className="lab-section vl-shell">
    <header className="vl-titlebar">
      <div><p className="eyebrow">VISUAL SET LABORATORY</p><h3>Video architecture</h3></div>
      <output className={snapshot.setEnabled ? 'is-live' : ''} aria-live="polite"><i />{snapshot.setEnabled ? 'MIX APPLIED TO PLANT SET' : 'LAB ISOLATED FROM PLANT SET'}</output>
    </header>

    <div className="vl-flow" aria-label="Video signal path">
      <span><b>01</b>SOURCES<small>{snapshot.layers.length} LOADED</small></span><i>→</i>
      <span><b>02</b>MIX<small>{mixedLayers.length} ACTIVE</small></span><i>→</i>
      <span className={snapshot.setEnabled ? 'is-live' : ''}><b>03</b>PLANT SET<small>{snapshot.setEnabled ? 'LIVE' : 'LAB ONLY'}</small></span><i>→</i>
      <span><b>04</b>OUTPUT<small>{output.programOpen ? 'PRODUCER LIVE' : 'MAIN PREVIEW'}</small></span>
    </div>

    <div className="vl-monitors">
      <figure><figcaption><span>SOURCE INSPECTOR</span><b>{activeLayer?.name ?? 'NO SOURCE'}</b></figcaption>{activeLayer ? <SourceVideoPreview layerId={activeLayer.id} /> : <div className="video-monitor-empty">SELECT A SOURCE MODULE</div>}</figure>
      <figure className="vl-mix-monitor"><figcaption><span>LAB MIX · BEFORE SET</span><b>{mixStatus}</b></figcaption><VideoMixPreviewCanvas /></figure>
      <figure className={snapshot.setEnabled ? 'vl-program-monitor is-live' : 'vl-program-monitor'}><figcaption><span>PLANT SET · MAIN OUTPUT</span><b>{snapshot.setEnabled ? 'SET LIVE' : 'SET OFF'}</b></figcaption><ProgramPreviewCanvas /></figure>
    </div>

    <section className="vl-stage vl-source-stage">
      <header><div><b>01 · SOURCE RACK</b><small>Import material. Nothing reaches the plant until it enters the Mix and SET is enabled.</small></div><button onClick={() => input.current?.click()}>＋ ADD VIDEO / GIF</button></header>
      <div className={dragging ? 'vl-drop is-dragging' : 'vl-drop'} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={drop}>
        <strong>{dragging ? 'RELEASE TO CREATE MODULES' : 'DROP UP TO 4 VIDEO MODULES'}</strong><small>MP4 · MOV · WEBM · OGV · GIF · local decoding</small>
        <input ref={input} hidden multiple type="file" accept="video/*,image/gif,.mp4,.m4v,.mov,.webm,.ogv,.gif" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = '' }} />
      </div>
      <div className="vl-source-options">
        <label><input type="checkbox" checked={snapshot.autoPreview} onChange={(event) => videoLayerEngine.setAutoPreview(event.target.checked)} /><span>AUTO-START NEW SOURCES</span></label>
        <label><input type="checkbox" checked={snapshot.loop} onChange={(event) => videoLayerEngine.setLoop(event.target.checked)} /><span>LOOP SOURCES</span></label>
        <label><input type="checkbox" checked={snapshot.synchronized} onChange={(event) => videoLayerEngine.setSynchronized(event.target.checked)} /><span>SYNC PLAYHEADS</span></label>
      </div>
    </section>

    <section className="vl-stage vl-mix-stage">
      <header><div><b>02 · MODULE MIXER</b><small>Top module is visually in front. Only modules marked IN MIX enter the live composite.</small></div><output>{mixedLayers.length} IN MIX</output></header>
      <div className="vl-mix-toolbar">
        <button className={snapshot.compositeMode === 'merged' ? 'active' : ''} onClick={() => videoLayerEngine.setCompositeMode('merged')}>STACK MIX</button>
        <button className={snapshot.compositeMode === 'single' ? 'active' : ''} onClick={() => videoLayerEngine.setCompositeMode('single')}>SOLO SELECTED</button>
        <button onClick={() => videoLayerEngine.addAllToMix()} disabled={!snapshot.layers.length}>ALL → MIX</button>
        <button onClick={() => videoLayerEngine.clearMix()} disabled={!snapshot.layers.some((layer) => layer.mixEnabled)}>CLEAR MIX</button>
        <button className={mixIsPlaying ? 'active' : ''} onClick={() => void videoLayerEngine.playOutput()} disabled={!mixedLayers.length || !mixHasPaused}>▶ PLAY MIX</button>
        <button onClick={() => videoLayerEngine.pauseOutput()} disabled={!mixIsPlaying}>Ⅱ HOLD MIX</button>
      </div>
      <div className="vl-module-list">
        {displayLayers.map((layer, index) => {
          const stackIndex = snapshot.layers.findIndex((entry) => entry.id === layer.id)
          return <article key={layer.id} className={`${snapshot.activeLayerId === layer.id ? 'is-selected ' : ''}${layer.mixEnabled ? 'is-mixed ' : ''}`} onClick={() => videoLayerEngine.setActiveLayer(layer.id)}>
            <div className="vl-module-preview"><LayerMediaBox layerId={layer.id} /><span>{layer.playing ? 'PLAY' : 'HOLD'}</span></div>
            <header><div><small>LAYER {String(displayLayers.length - index).padStart(2, '0')}</small><strong title={layer.name}>{layer.name}</strong></div><button className={layer.mixEnabled ? 'active' : ''} aria-pressed={layer.mixEnabled} onClick={(event) => { stop(event); videoLayerEngine.setLayerInMix(layer.id, !layer.mixEnabled) }}>{layer.mixEnabled ? 'IN MIX ✓' : 'ADD TO MIX'}</button></header>
            <div className="vl-module-transport">
              <button onClick={(event) => { stop(event); void videoLayerEngine.playLayer(layer.id) }} disabled={layer.playing}>▶ PLAY</button>
              <button onClick={(event) => { stop(event); videoLayerEngine.pauseLayer(layer.id) }} disabled={!layer.playing}>Ⅱ HOLD</button>
              <button onClick={(event) => { stop(event); videoLayerEngine.setActiveLayer(layer.id); videoLayerEngine.soloActiveInMix() }}>SOLO</button>
              <button title="Move forward" disabled={stackIndex === snapshot.layers.length - 1} onClick={(event) => { stop(event); videoLayerEngine.moveLayer(layer.id, 'up') }}>↑</button>
              <button title="Move backward" disabled={stackIndex === 0} onClick={(event) => { stop(event); videoLayerEngine.moveLayer(layer.id, 'down') }}>↓</button>
              <button title="Remove source" onClick={(event) => { stop(event); videoLayerEngine.removeLayer(layer.id) }}>×</button>
            </div>
            <div className="vl-module-controls">
              <label><span>COMPOSITE</span><select value={layer.blendMode} onClick={stop} onChange={(event) => videoLayerEngine.updateLayer(layer.id, { blendMode: event.target.value as VideoBlendMode })}>{blendModes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <Range label="MIX LEVEL" value={layer.opacity} min={0} max={1} onValue={(value) => videoLayerEngine.updateLayer(layer.id, { opacity: value })} />
              <Range label="AUDIO DRIVE" value={layer.reactivity} min={0} max={2} onValue={(value) => videoLayerEngine.updateLayer(layer.id, { reactivity: value })} />
              <Range label="PLAY SPEED" value={layer.playbackRate} min={0.25} max={2} disabled={layer.mediaKind === 'gif'} onValue={(value) => videoLayerEngine.updateLayer(layer.id, { playbackRate: value })} />
            </div>
          </article>
        })}
        {!snapshot.layers.length && <div className="vl-empty">Import video or GIF material to create the first module.</div>}
      </div>
    </section>

    <section className="vl-stage vl-look-stage">
      <header><div><b>03 · LOOK RACK</b><small>Non-destructive processors affect the complete moving Mix before it becomes the SET.</small></div></header>
      <div className="vl-look-presets">{Object.entries(looks).map(([name, settings]) => <button key={name} onClick={() => videoLayerEngine.setProcesses(settings)}>{name.toUpperCase()}</button>)}</div>
      <div className="vl-effect-racks">{effectRacks.map((rack) => <article key={rack.name}><header><b>{rack.name}</b><small>{rack.description}</small></header>{rack.controls.map((control) => <Range key={control.key} label={control.label} value={snapshot.processes[control.key]} min={control.min} max={control.max} onValue={(value) => setProcess(control.key, value)} />)}</article>)}</div>
    </section>

    <section className={snapshot.setEnabled ? 'vl-stage vl-set-stage is-live' : 'vl-stage vl-set-stage'}>
      <header><div><b>04 · PLANT SET OUTPUT</b><small>The LAB Mix remains private until this stage is switched on.</small></div><output>{snapshot.setEnabled ? 'LIVE' : 'OFFLINE'}</output></header>
      <div className="vl-set-controls">
        <button className={snapshot.setEnabled ? 'vl-set-switch active' : 'vl-set-switch'} disabled={!mixedLayers.length} onClick={() => videoLayerEngine.setSetEnabled(!snapshot.setEnabled)}>{snapshot.setEnabled ? '■ REMOVE MIX FROM PLANT SET' : '▶ APPLY MIX AS PLANT SET'}</button>
        <Range label="SET PRESENCE" value={snapshot.setOpacity} min={0} max={1} onValue={(value) => videoLayerEngine.setSetOpacity(value)} />
        <button className={output.programOpen ? 'active' : ''} disabled={!output.canvasReady} onClick={() => void (output.programOpen ? videoOutputRouter.closeProgram() : videoOutputRouter.openProgram())}>{output.programOpen ? 'CLOSE PRODUCER WINDOW' : 'OPEN PRODUCER WINDOW ↗'}</button>
      </div>
      <small className="vl-set-note">Plant SET = the mixed video behind the organism. Producer = the complete plant scene prepared for fullscreen HDMI/USB capture.</small>
    </section>

    <section className="vl-stage vl-screen-stage">
      <header><div><b>OPTIONAL · ORGAN SCREENS</b><small>Place selected media on plant mini-screens. This is separate from the background SET.</small></div><label className="vl-toggle"><input type="checkbox" checked={snapshot.plantScreens.enabled} onChange={(event) => videoLayerEngine.setPlantScreens({ enabled: event.target.checked })} /><span>{snapshot.plantScreens.enabled ? 'ON' : 'OFF'}</span></label></header>
      <div className="vl-screen-controls">
        <label><span>CONTENT</span><select value={snapshot.plantScreens.content} onChange={(event) => videoLayerEngine.setPlantScreens({ content: event.target.value as 'video' | 'image' | 'audio' | 'data' })}><option value="video">Video source</option><option value="image">Still image</option><option value="audio">Audio signal</option><option value="data">Plant data</option></select></label>
        <Range label="SCREEN COUNT" value={snapshot.plantScreens.count} min={1} max={8} step={1} onValue={(value) => videoLayerEngine.setPlantScreens({ count: value })} />
        <Range label="AUDIO DRIVE" value={snapshot.plantScreens.reactivity} min={0} max={2} onValue={(value) => videoLayerEngine.setPlantScreens({ reactivity: value })} />
      </div>
      {snapshot.plantScreens.content === 'video' && <label className="vl-wide-select"><span>SCREEN SOURCE</span><select value={snapshot.plantScreens.videoLayerId ?? snapshot.activeLayerId ?? ''} onChange={(event) => videoLayerEngine.setPlantScreens({ videoLayerId: event.target.value })}><option value="">No video</option>{snapshot.layers.map((layer) => <option key={layer.id} value={layer.id}>{layer.name}</option>)}</select></label>}
      {snapshot.plantScreens.content === 'image' && <div className="vl-image-source"><label><span>STILL SOURCE</span><select value={snapshot.plantScreens.imageId ?? ''} onChange={(event) => videoLayerEngine.setPlantScreens({ imageId: event.target.value })}><option value="">No image</option>{snapshot.screenImages.map((image) => <option key={image.id} value={image.id}>{image.name}</option>)}</select></label><button onClick={() => imageInput.current?.click()}>ADD STILL</button><input ref={imageInput} hidden multiple type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={(event) => { if (event.target.files) videoLayerEngine.addScreenImages(Array.from(event.target.files)); event.target.value = '' }} /></div>}
    </section>

    {snapshot.error && <p className="source-warning" role="alert">{snapshot.error}</p>}
    {output.error && <p className="source-warning" role="alert">{output.error}</p>}
  </section>
}

function Range({ label, value, min, max, step = 0.01, disabled = false, onValue }: { label: string; value: number; min: number; max: number; step?: number; disabled?: boolean; onValue: (value: number) => void }) {
  return <label className="vl-range"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onValue(Number(event.target.value))} /><em>{disabled ? 'NATIVE' : step === 1 ? Math.round(value) : value.toFixed(2)}</em></label>
}
