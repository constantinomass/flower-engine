import { useEffect, useRef, useState } from 'react'
import { controller } from '../../app/AudioPlantController'
import { micTempoMatcher } from '../../audio/tempo/MicTempoMatcher'
import { useMicTempo } from '../../audio/tempo/useMicTempo'
import { LiveListeningRadar } from './LiveListeningRadar'
import { RecognitionResultPanel } from '../../features/musicRecognition/ui/RecognitionResultPanel'

type VisualMode = 'rays' | 'orbital' | 'particles'

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const meterNames = ['RMS', 'BASS', 'MIDS', 'HIGHS', 'CENTROID'] as const

export function LiveAudioWorkbench({ active, microphoneActive, onStart, onStop, onStartRadar, onChooseFile }: {
  active: boolean
  microphoneActive: boolean
  onStart: () => Promise<void>
  onStop: () => Promise<void>
  onStartRadar: () => Promise<void>
  onChooseFile: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const meterBars = useRef<Array<HTMLElement | null>>([])
  const meterValues = useRef<Array<HTMLElement | null>>([])
  const [gain, setGain] = useState(1.2)
  const [smoothing, setSmoothing] = useState(0.62)
  const [trail, setTrail] = useState(0.12)
  const [mode, setMode] = useState<VisualMode>('rays')
  const radar = useMicTempo()
  const radarListening = radar.status === 'requesting' || radar.status === 'listening' || radar.status === 'locked'

  useEffect(() => { controller.audio.setResponseGain(gain) }, [gain])
  useEffect(() => { controller.audio.setAnalysisSmoothing(smoothing) }, [smoothing])

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d', { alpha: false })
    if (!element || !context) return
    let animationFrame = 0
    let phase = 0
    let width = 1
    let height = 1
    const resize = () => {
      const bounds = element.getBoundingClientRect()
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      width = Math.max(1, bounds.width)
      height = Math.max(1, bounds.height)
      element.width = Math.max(1, Math.round(width * ratio))
      element.height = Math.max(1, Math.round(height * ratio))
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.fillStyle = '#030705'
      context.fillRect(0, 0, width, height)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()
    const updateMeter = (index: number, value: number) => {
      const normalized = clamp01(value)
      if (meterBars.current[index]) meterBars.current[index]!.style.transform = `scaleX(${normalized})`
      if (meterValues.current[index]) meterValues.current[index]!.textContent = String(Math.round(normalized * 100))
    }
    const draw = () => {
      const frame = active ? controller.getAudioFrame() : undefined
      const signal = frame?.semantic
      const rms = clamp01((frame?.rms ?? 0.008) * gain * 2.4)
      const bass = clamp01((signal?.bassEnergy ?? 0.015) * gain)
      const mids = clamp01((((signal?.lowMidEnergy ?? 0.015) + (signal?.midEnergy ?? 0.015) + (signal?.highMidEnergy ?? 0.015)) / 3) * gain)
      const highs = clamp01((signal?.trebleEnergy ?? 0.015) * gain)
      const centroid = clamp01(frame?.centroid ?? 0.12)
      const energy = clamp01((rms + bass + mids + highs) / 4)
      updateMeter(0, rms); updateMeter(1, bass); updateMeter(2, mids); updateMeter(3, highs); updateMeter(4, centroid)
      context.globalCompositeOperation = 'source-over'
      context.fillStyle = `rgba(3,7,5,${trail})`
      context.fillRect(0, 0, width, height)
      const centerX = width / 2
      const centerY = height / 2
      const radiusLimit = Math.min(width, height)
      phase += 0.006 + (active ? rms * 0.035 : 0.0015)
      context.save()
      context.translate(centerX, centerY)
      context.globalCompositeOperation = 'lighter'
      context.lineWidth = 0.8
      if (mode === 'rays') {
        for (let index = 0; index < 88; index += 1) {
          const angle = index / 88 * Math.PI * 2 + phase * 0.2
          const modulation = Math.sin(index * 0.73 + phase * 6) * 0.5 + 0.5
          const inner = 18 + energy * 22
          const length = 45 + bass * 92 + mids * 48 + highs * 125 * modulation
          context.beginPath()
          context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner)
          context.lineTo(Math.cos(angle) * (inner + length), Math.sin(angle) * (inner + length))
          context.strokeStyle = `hsla(${92 + centroid * 190 + index * 0.35},88%,70%,${0.06 + energy * 0.5})`
          context.stroke()
        }
      } else if (mode === 'orbital') {
        for (let ring = 0; ring < 22; ring += 1) {
          const radius = 18 + ring * Math.max(3.5, radiusLimit / 150) + Math.sin(phase * 3 + ring * 0.4) * rms * 28
          context.beginPath()
          for (let angle = 0; angle <= Math.PI * 2 + 0.06; angle += 0.06) {
            const modulation = 1 + Math.sin(angle * (3 + ring % 5) + phase * (2 + ring * 0.03)) * energy * 0.16
            const x = Math.cos(angle) * radius * modulation
            const y = Math.sin(angle) * radius * modulation
            if (angle === 0) context.moveTo(x, y); else context.lineTo(x, y)
          }
          context.strokeStyle = `hsla(${105 + ring * 5 + centroid * 120},85%,71%,${0.055 + energy * 0.24})`
          context.stroke()
        }
      } else {
        for (let index = 0; index < 280; index += 1) {
          const angle = index * 2.399 + phase * (0.2 + highs * 0.4)
          const radius = index / 280 * radiusLimit * 0.43 * (0.7 + energy * 0.5)
          const jitter = Math.sin(index * 0.61 + phase * 8) * bass * 28
          const x = Math.cos(angle) * (radius + jitter)
          const y = Math.sin(angle) * (radius + jitter)
          context.fillStyle = `hsla(${95 + centroid * 190 + index * 0.16},90%,71%,${0.045 + energy * 0.55})`
          const size = 0.8 + highs * 2.4
          context.fillRect(x, y, size, size)
        }
      }
      context.beginPath()
      context.arc(0, 0, 9 + energy * 26, 0, Math.PI * 2)
      context.fillStyle = `hsla(${96 + centroid * 190},92%,74%,${0.2 + energy * 0.62})`
      context.fill()
      context.restore()
      animationFrame = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(animationFrame); observer.disconnect() }
  }, [active, gain, mode, trail])

  const toggleRadar = () => void (radarListening ? micTempoMatcher.stop() : onStartRadar())
  return <div className="live-io-workbench">
    <header className="live-io-title"><span>● AUDIO IN / VISUAL OUT</span><b className={active ? 'live' : ''}>{microphoneActive ? 'LIVE · MIC' : active ? 'LIVE · FILE' : 'IDLE'}</b></header>
    <div className="live-io-grid">
      <aside className="live-io-controls">
        <p>INPUT</p>
        <button className={microphoneActive ? 'active' : ''} onClick={() => void (microphoneActive ? onStop() : onStart())}>{microphoneActive ? '■ END MICROPHONE' : '● MICROPHONE'}</button>
        <button className={active && !microphoneActive ? 'active' : ''} onClick={onChooseFile}>◇ AUDIO FILE</button>
        <button disabled={!microphoneActive} className={radarListening ? 'active' : ''} onClick={toggleRadar}>{radarListening ? '■ STOP MIC RADAR' : '◎ MIC RADAR'}</button>
        <i />
        <p>ENGINE</p>
        <label>GAIN <span>{gain.toFixed(2)}</span><input type="range" min="0.2" max="3" step="0.01" value={gain} onChange={(event) => setGain(Number(event.target.value))} /></label>
        <label>SMOOTH <span>{smoothing.toFixed(2)}</span><input type="range" min="0" max="0.98" step="0.01" value={smoothing} onChange={(event) => setSmoothing(Number(event.target.value))} /></label>
        <label>TRAIL <span>{trail.toFixed(2)}</span><input type="range" min="0.02" max="0.4" step="0.01" value={trail} onChange={(event) => setTrail(Number(event.target.value))} /></label>
      </aside>
      <section className="live-io-stage"><canvas ref={canvas} aria-label="Real-time audio generative field" /><span>REALTIME AUDIO → GENERATIVE FIELD</span></section>
      <aside className="live-io-monitor">
        <p>VISUAL MODE</p>
        {(['rays', 'orbital', 'particles'] as const).map((item) => <button key={item} className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>{item.toUpperCase()}</button>)}
        <i />
        <p>SIGNAL</p>
        <div className="live-signal-meters">{meterNames.map((name, index) => <div key={name}><span>{name}</span><i><b ref={(node) => { meterBars.current[index] = node }} /></i><em ref={(node) => { meterValues.current[index] = node }}>0</em></div>)}</div>
        <small>FFT 2048<br />SEMANTIC DSP<br />CANVAS 2D<br />60 FPS TARGET</small>
      </aside>
    </div>
    <RecognitionResultPanel active={active} />
    <LiveListeningRadar feeding={microphoneActive} onStart={onStart} onStop={onStop} onStartRadar={onStartRadar} controls={false} />
  </div>
}
