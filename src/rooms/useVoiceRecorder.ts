import { useEffect, useRef, useState } from 'react'
import { MAX_VOICE_SECONDS, type Voice } from '@/rooms/protocol'

/** AAC first, because every browser can play it. Firefox can only record Opus. */
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus']
/** Enough for speech, and small enough for a slow connection. */
const BITS_PER_SECOND = 32_000
/** A shorter press is a tap: recording then goes on without holding. */
const TAP_MS = 400

type Phase = 'idle' | 'holding' | 'locked'
/** `keep` hands the recording over without sending it. */
type Outcome = 'send' | 'keep' | 'discard'
type Take = { recorder?: MediaRecorder; startedAt: number; outcome: Outcome }

/** Records one voice message at a time. Stops and discards it when `active` turns false. */
export function useVoiceRecorder(
  active: boolean,
  onFinish: (voice: Voice, sendNow: boolean) => void,
) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState(false)
  const takeRef = useRef<Take>(undefined)

  useEffect(() => () => stop('discard'), [active])

  async function start(how: 'holding' | 'locked') {
    if (takeRef.current) return
    // `keep` applies when the browser ends the recording, for example when the microphone is unplugged
    const take: Take = { startedAt: 0, outcome: 'keep' }
    takeRef.current = take
    setPhase(how)
    setSeconds(0)
    setFailed(false)

    let stream: MediaStream | undefined
    const turnOffMicrophone = () => stream?.getTracks().forEach((track) => track.stop())
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // Discarded while the browser was still asking for permission
      if (takeRef.current !== take) return turnOffMicrophone()
      const recorder = record(stream, take)
      recorder.addEventListener('stop', turnOffMicrophone)
    } catch {
      turnOffMicrophone()
      if (takeRef.current !== take) return
      reset()
      setFailed(true)
    }
  }

  function record(stream: MediaStream, take: Take) {
    const recorder = new MediaRecorder(stream, {
      mimeType: FORMATS.find((format) => MediaRecorder.isTypeSupported(format)),
      audioBitsPerSecond: BITS_PER_SECOND,
    })
    const chunks: Blob[] = []
    const elapsed = () => Math.min((Date.now() - take.startedAt) / 1000, MAX_VOICE_SECONDS)
    const timer = setInterval(() => {
      setSeconds(elapsed())
      if (elapsed() >= MAX_VOICE_SECONDS) stop('keep')
    }, 200)

    recorder.ondataavailable = ({ data }) => void chunks.push(data)
    recorder.onstop = () => {
      clearInterval(timer)
      if (takeRef.current === take) reset()
      if (take.outcome === 'discard') return

      // Without the codecs, which the room does not accept
      const recording = new Blob(chunks, { type: recorder.mimeType.split(';')[0] })
      if (!recording.size) return setFailed(true)
      const length = Math.max(1, elapsed())
      const reader = new FileReader()
      reader.onload = () =>
        onFinish({ audio: reader.result as string, seconds: length }, take.outcome === 'send')
      reader.readAsDataURL(recording)
    }

    recorder.start()
    take.startedAt = Date.now()
    take.recorder = recorder
    // Two sounds at once, and the microphone would record the other one
    document.querySelectorAll('audio').forEach((audio) => audio.pause())
    return recorder
  }

  function reset() {
    takeRef.current = undefined
    setPhase('idle')
  }

  function stop(outcome: Outcome) {
    const take = takeRef.current
    if (!take) return
    take.outcome = outcome
    if (take.recorder?.state === 'recording') take.recorder.stop()
    // Right away when discarding, so that the finger that still holds the button does nothing more
    if (!take.recorder || outcome === 'discard') reset()
  }

  const lock = () => setPhase('locked')

  /**
   * The finger or mouse let go of the button. `outcome` is for a real hold: a tap, or a hold that
   * ended while the browser was asking for permission, goes on recording.
   */
  function release(outcome: Outcome) {
    if (phase !== 'holding') return
    const { recorder, startedAt } = takeRef.current ?? {}
    if (recorder && Date.now() - startedAt! > TAP_MS) stop(outcome)
    else lock()
  }

  return { phase, seconds, failed, start, stop, lock, release }
}
