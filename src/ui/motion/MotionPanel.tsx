import { useEffect, useRef, useState } from 'react'
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { controller } from '../../app/AudioPlantController'

const BODY_POINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]

export function MotionPanel({ onClose, onMinimize }: { onClose: () => void; onMinimize: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [active, setActive] = useState(false)
  const [status, setStatus] = useState('Camera is off')
  const [energy, setEnergy] = useState(0)
  const runtime = useRef<{ stream?: MediaStream; landmarker?: PoseLandmarker; animation?: number; previous?: NormalizedLandmark[]; lastBloom: number; sustained: number }>({ lastBloom: 0, sustained: 0 })

  const stop = () => {
    if (runtime.current.animation) cancelAnimationFrame(runtime.current.animation)
    runtime.current.stream?.getTracks().forEach((track) => track.stop())
    runtime.current.landmarker?.close()
    runtime.current = { lastBloom: 0, sustained: 0 }
    setActive(false); setEnergy(0); setStatus('Camera is off')
  }

  useEffect(() => stop, [])

  const start = async () => {
    try {
      setStatus('Loading local pose model…')
      const files = await FilesetResolver.forVisionTasks('/models/wasm', true)
      const landmarker = await PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/models/pose/pose_landmarker_lite.task' },
        runningMode: 'VIDEO', numPoses: 3, minPoseDetectionConfidence: 0.55,
        minPosePresenceConfidence: 0.55, minTrackingConfidence: 0.5,
      })
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false })
      runtime.current.landmarker = landmarker; runtime.current.stream = stream
      if (!video.current) return
      video.current.srcObject = stream
      await video.current.play()
      setActive(true); setStatus('Looking for human movement')
      let lastInference = 0
      const analyse = () => {
        const now = performance.now()
        if (video.current && video.current.readyState >= 2 && now - lastInference > 85) {
          lastInference = now
          const result = landmarker.detectForVideo(video.current, now)
          const poses = result.landmarks
          const primary = poses[0]
          let score = 0
          if (primary && runtime.current.previous) {
            for (const index of BODY_POINTS) {
              const point = primary[index]; const previous = runtime.current.previous[index]
              if (point && previous && (point.visibility ?? 1) > 0.45) score += Math.hypot(point.x - previous.x, point.y - previous.y, (point.z - previous.z) * 0.35)
            }
            score = Math.min(1, score / BODY_POINTS.length * 12)
          }
          runtime.current.previous = primary
          runtime.current.sustained = score > 0.28 ? runtime.current.sustained + 1 : Math.max(0, runtime.current.sustained - 1)
          setEnergy((old) => old + (score - old) * (score > old ? 0.42 : 0.13))
          if (!primary) setStatus('No person detected')
          else if (runtime.current.sustained >= 5) {
            setStatus('Dance energy detected')
            if (now - runtime.current.lastBloom > 8000) {
              controller.triggerDanceBloom(Math.max(0.5, score))
              runtime.current.lastBloom = now
              runtime.current.sustained = 0
              setStatus('Instant bloom formed')
            }
          } else setStatus('Person present · move to bloom')
          drawOverlay(poses, overlay.current)
        }
        runtime.current.animation = requestAnimationFrame(analyse)
      }
      analyse()
    } catch (error) {
      stop()
      setStatus(error instanceof Error ? error.message : 'Camera could not start')
    }
  }

  return <aside className="panel motion-panel">
    <button className="panel-close" onClick={() => { stop(); onClose() }} aria-label="Close">×</button>
    <button className="panel-minimize" onClick={onMinimize} aria-label="Minimize">—</button>
    <p className="eyebrow">KINETIC POLLINATION</p>
    <h2>Dance monitor</h2>
    <div className={active ? 'motion-monitor active' : 'motion-monitor'}>
      <video ref={video} muted playsInline />
      <canvas ref={overlay} width="640" height="480" />
      {!active && <span>LOCAL POSE VISION</span>}
    </div>
    <div className="dance-meter"><i style={{ width: `${energy * 100}%` }} /><b>{Math.round(energy * 100)}</b></div>
    <p className="motion-status">{status}</p>
    <button className="primary-action" onClick={active ? stop : () => void start()}>{active ? 'Stop motion monitor' : 'Enable camera'}</button>
    <p className="privacy-note">Frames stay on this device. A local pose model measures coordinated limb movement; only dance energy and bloom events enter plant memory.</p>
  </aside>
}

function drawOverlay(poses: NormalizedLandmark[][], canvas: HTMLCanvasElement | null) {
  if (!canvas) return
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = 'rgba(196,255,101,.82)'
  context.strokeStyle = 'rgba(214,186,255,.72)'
  for (const pose of poses) {
    context.beginPath()
    BODY_POINTS.forEach((index, order) => {
      const point = pose[index]
      if (!point || (point.visibility ?? 1) < 0.45) return
      const x = (1 - point.x) * canvas.width; const y = point.y * canvas.height
      context.moveTo(x + 3, y); context.arc(x, y, 3, 0, Math.PI * 2)
      if (order > 0) {
        const previous = pose[BODY_POINTS[order - 1]]
        if (previous) { context.moveTo((1 - previous.x) * canvas.width, previous.y * canvas.height); context.lineTo(x, y) }
      }
    })
    context.fill(); context.stroke()
  }
}
