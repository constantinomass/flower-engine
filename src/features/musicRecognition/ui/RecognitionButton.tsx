import { musicRecognitionService } from '../musicRecognition'
import { useMusicRecognition } from '../useMusicRecognition'

export function RecognitionButton({ active }: { active: boolean }) {
  const recognition = useMusicRecognition()
  const busy = recognition.status === 'listening' || recognition.status === 'matching'
  return <button className={busy ? 'active' : ''} disabled={!active && !busy} onClick={() => void (busy ? musicRecognitionService.cancelRecognition() : musicRecognitionService.startRecognition())}>
    {busy ? '■ CANCEL' : '◎ IDENTIFY'}
  </button>
}
