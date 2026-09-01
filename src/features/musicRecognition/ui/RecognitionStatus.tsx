import type { RecognitionSnapshot } from '../MusicRecognitionService'

const statusCopy: Record<RecognitionSnapshot['status'], string> = {
  idle: 'READY',
  listening: 'LISTENING…',
  matching: 'MATCHING…',
  matched: 'MATCHED',
  'no-match': 'NO MATCH',
  error: 'ERROR',
}

export function RecognitionStatus({ recognition }: { recognition: RecognitionSnapshot }) {
  return <div className="recognition-state"><i /><span>{statusCopy[recognition.status]}</span></div>
}
