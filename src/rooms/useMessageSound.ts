import { useCallback, useEffect, useRef } from 'react'

/** In milliseconds. Messages that come closer together than this share one sound. */
const MIN_GAP = 1000
/** In milliseconds. A sound that the browser held back for longer than this is dropped. */
const MAX_DELAY = 1000

/**
 * Returns a function that plays the sound for a new message, also while the tab is in the background.
 * Browsers allow no sound until the person has clicked, tapped or typed on the site.
 */
export function useMessageSound() {
  const contextRef = useRef<AudioContext>(undefined)
  const lastPlayedRef = useRef(0)

  useEffect(() => {
    const context = new AudioContext()
    contextRef.current = context
    // For as long as the chat is open, because phones also stop the audio on a call or a screen lock
    const wake = () => void resume(context)
    document.addEventListener('click', wake)
    document.addEventListener('keydown', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('click', wake)
      document.removeEventListener('keydown', wake)
      document.removeEventListener('visibilitychange', wake)
      void context.close()
    }
  }, [])

  return useCallback(async () => {
    const context = contextRef.current
    const now = Date.now()
    if (!context || now - lastPlayedRef.current < MIN_GAP) return
    lastPlayedRef.current = now
    await resume(context)
    // Without this, every message from before the first tap would sound at once on that tap
    if (context.state === 'running' && Date.now() - now < MAX_DELAY) chime(context)
  }, [])
}

async function resume(context: AudioContext) {
  if (context.state === 'running' || context.state === 'closed') return
  // Refused by the browser: the next tap tries again
  await context.resume().catch(() => {})
}

/** Two short rising notes. */
function chime(context: AudioContext) {
  for (const [delay, frequency] of [
    [0, 880],
    [0.12, 1319],
  ]) {
    const start = context.currentTime + delay
    const note = new OscillatorNode(context, { frequency })
    const volume = new GainNode(context, { gain: 0 })
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(0.25, start + 0.01)
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.3)
    note.connect(volume).connect(context.destination)
    note.start(start)
    note.stop(start + 0.3)
  }
}
