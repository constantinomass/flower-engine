import { useMicTempo } from '../../../audio/tempo/useMicTempo'
import { RecognitionButton } from './RecognitionButton'
import { RecognitionStatus } from './RecognitionStatus'
import { useMusicRecognition } from '../useMusicRecognition'

export function RecognitionResultPanel({ active }: { active: boolean }) {
  const recognition = useMusicRecognition()
  const radar = useMicTempo()
  const result = recognition.currentResult
  const identity = [result?.artist, result?.title].filter(Boolean).join(' — ') || 'AWAITING IDENTIFICATION'
  const rolling = `${identity}${result?.album ? ` · ${result.album}` : ''}${result?.genre ? ` · ${result.genre}` : ''}`
  const message = recognition.error ?? (recognition.status === 'listening' ? 'SAMPLING EXISTING AUDIO INPUT' : recognition.status === 'matching' ? 'PROVIDER MATCH IN PROGRESS' : recognition.status === 'matched' ? 'IDENTITY STORED IN PLANT MEMORY' : recognition.status === 'no-match' ? 'NO CATALOGUE MATCH RETURNED' : 'PRESS IDENTIFY WHILE AUDIO INPUT IS ACTIVE')
  return <section className={`track-recognition ${recognition.status}`}>
    <header><span><i />MUSIC RECOGNITION</span><b>{recognition.providerId === 'mock' ? 'DEVELOPMENT · MOCK' : recognition.providerId.toUpperCase()}</b></header>
    <div className="track-recognition-main">
      <div className="track-ticker"><p className={rolling.length > 62 ? 'rolling' : ''}>{rolling}</p></div>
      <RecognitionButton active={active} />
      <RecognitionStatus recognition={recognition} />
    </div>
    <div className="track-data">
      <span>ARTIST <b>{result?.artist ?? '—'}</b></span>
      <span>TRACK <b>{result?.title ?? '—'}</b></span>
      <span>ALBUM <b>{result?.album ?? '—'}</b></span>
      <span>GENRE <b>{result?.genre ?? '—'}</b></span>
      <span>BPM <b>{radar.bpm || '—'}</b></span>
      <span>MEMORY <b>{recognition.history.length}</b></span>
    </div>
    <footer><span>{message}</span><b>IDENTITY ≠ AUDIO GENOME</b></footer>
  </section>
}
