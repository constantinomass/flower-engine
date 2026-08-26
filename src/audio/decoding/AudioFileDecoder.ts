export const AUDIO_FILE_ACCEPT = 'audio/*,.wav,.wave,.mp3,.m4a,.mp4a,.aac,.aif,.aiff,.aifc,.ogg,.oga,.opus,.flac,.caf,.webm,.weba'

const audioExtension = /\.(wav|wave|mp3|m4a|mp4a|aac|aif|aiff|aifc|ogg|oga|opus|flac|caf|webm|weba)$/i
const aiffExtension = /\.(aif|aiff|aifc)$/i

export const isSupportedAudioFile = (file: File) => file.type.startsWith('audio/') || audioExtension.test(file.name)

function fourCC(view: DataView, offset: number) {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3))
}

function extended80(view: DataView, offset: number) {
  const signExponent = view.getUint16(offset, false)
  const sign = signExponent & 0x8000 ? -1 : 1
  const exponent = signExponent & 0x7fff
  if (!exponent) return 0
  const high = view.getUint32(offset + 2, false)
  const low = view.getUint32(offset + 6, false)
  return sign * (high * 2 ** (exponent - 16383 - 31) + low * 2 ** (exponent - 16383 - 63))
}

function decodeAiffPcm(context: BaseAudioContext, data: ArrayBuffer) {
  const view = new DataView(data)
  if (view.byteLength < 12 || fourCC(view, 0) !== 'FORM') throw new Error('Invalid AIFF container')
  const form = fourCC(view, 8)
  if (form !== 'AIFF' && form !== 'AIFC') throw new Error('Unsupported AIFF form')
  let commOffset = -1
  let soundOffset = -1
  let soundSize = 0
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const id = fourCC(view, offset)
    const size = view.getUint32(offset + 4, false)
    const body = offset + 8
    if (id === 'COMM') commOffset = body
    if (id === 'SSND') { soundOffset = body; soundSize = size }
    offset = body + size + (size & 1)
  }
  if (commOffset < 0 || soundOffset < 0 || soundSize < 8) throw new Error('AIFF is missing COMM or SSND data')
  const channels = view.getUint16(commOffset, false)
  const declaredFrames = view.getUint32(commOffset + 2, false)
  const bits = view.getUint16(commOffset + 6, false)
  const sampleRate = Math.round(extended80(view, commOffset + 8))
  const compression = form === 'AIFC' ? fourCC(view, commOffset + 18) : 'NONE'
  const littleEndian = compression === 'sowt'
  const float32 = compression === 'fl32' || compression === 'FL32'
  const float64 = compression === 'fl64' || compression === 'FL64'
  if (!['NONE', 'twos', 'sowt', 'fl32', 'FL32', 'fl64', 'FL64'].includes(compression)) throw new Error(`AIFF compression ${compression} is not supported`)
  if (!channels || channels > 32 || !sampleRate || sampleRate > 384000) throw new Error('AIFF audio parameters are invalid')
  const byteOffset = view.getUint32(soundOffset, false)
  const sampleStart = soundOffset + 8 + byteOffset
  const sampleEnd = Math.min(view.byteLength, soundOffset + soundSize)
  const bytesPerSample = float64 ? 8 : float32 ? 4 : Math.ceil(bits / 8)
  if (![1, 2, 3, 4, 8].includes(bytesPerSample)) throw new Error(`${bits}-bit AIFF samples are not supported`)
  const availableFrames = Math.floor(Math.max(0, sampleEnd - sampleStart) / (channels * bytesPerSample))
  const frames = Math.min(declaredFrames, availableFrames)
  if (!frames) throw new Error('AIFF contains no audio frames')
  const buffer = context.createBuffer(channels, frames, sampleRate)
  const readSample = (offset: number) => {
    if (float64) return view.getFloat64(offset, littleEndian)
    if (float32) return view.getFloat32(offset, littleEndian)
    if (bytesPerSample === 1) return view.getInt8(offset) / 128
    if (bytesPerSample === 2) return view.getInt16(offset, littleEndian) / 32768
    if (bytesPerSample === 3) {
      let value = littleEndian
        ? view.getUint8(offset) | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2) << 16
        : view.getUint8(offset) << 16 | view.getUint8(offset + 1) << 8 | view.getUint8(offset + 2)
      if (value & 0x800000) value -= 0x1000000
      return value / 8388608
    }
    return view.getInt32(offset, littleEndian) / 2147483648
  }
  for (let channel = 0; channel < channels; channel += 1) {
    const output = buffer.getChannelData(channel)
    for (let frame = 0; frame < frames; frame += 1) output[frame] = Math.max(-1, Math.min(1, readSample(sampleStart + (frame * channels + channel) * bytesPerSample)))
  }
  return buffer
}

export async function decodeAudioFile(context: BaseAudioContext, file: File): Promise<AudioBuffer> {
  const data = await file.arrayBuffer()
  const isAiff = aiffExtension.test(file.name) || (data.byteLength >= 12 && fourCC(new DataView(data), 0) === 'FORM' && ['AIFF', 'AIFC'].includes(fourCC(new DataView(data), 8)))
  if (isAiff) {
    try { return decodeAiffPcm(context, data) } catch (aiffError) {
      try { return await context.decodeAudioData(data.slice(0)) } catch { throw aiffError }
    }
  }
  try { return await context.decodeAudioData(data.slice(0)) } catch { throw new Error(`${file.name} is not supported by this browser's audio decoder`) }
}
