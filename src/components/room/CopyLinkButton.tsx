import { useHydrated } from '@tanstack/react-router'
import { Check, Link } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const labels = { idle: 'Copy link', copied: 'Copied', failed: 'Copy failed' }

export function CopyLinkButton() {
  const [state, setState] = useState<keyof typeof labels>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  return (
    <Button variant="outline" onClick={copy} disabled={!useHydrated()}>
      {state === 'copied' ? <Check /> : <Link />}
      <span aria-live="polite" className="max-[24rem]:sr-only">
        {labels[state]}
      </span>
    </Button>
  )
}
