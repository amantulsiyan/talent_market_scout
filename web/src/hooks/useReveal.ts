import { useEffect, useRef } from 'react'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Bring a panel that needs the user into view and move focus to it. */
export function useReveal<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!key || !ref.current) return
    ref.current.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
    ref.current.focus({ preventScroll: true })
  }, [key])
  return ref
}
