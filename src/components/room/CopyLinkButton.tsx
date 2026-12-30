import { useHydrated } from '@tanstack/react-router'
import { Check, Link, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

const states = {
  idle: { label: 'Copy link', Icon: Link },
  copied: { label: 'Copied', Icon: Check },
  failed: { label: 'Copy failed', Icon: X },
}

export function CopyLinkButton() {
  const [state, setState] = useState<keyof typeof states>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [state])

  const { label, Icon } = states[state]

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  return (
    <Button
      variant="outline"
      className="text-foreground focus-visible:ring-foreground"
      onClick={copy}
      disabled={!useHydrated()}
    >
      <Icon />
      <span aria-live="polite" className="max-[24rem]:sr-only">
        {label}
      </span>
    </Button>
  )
}
