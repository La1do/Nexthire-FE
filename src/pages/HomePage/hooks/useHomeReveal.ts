import { useEffect, useRef } from 'react'

export function useHomeReveal() {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = rootRef.current

    if (!root) return

    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-home-reveal]'))
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isCompactViewport = window.matchMedia('(max-width: 39.999rem)').matches

    if (prefersReducedMotion || isCompactViewport || !('IntersectionObserver' in window)) {
      targets.forEach((target) => target.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        window.requestAnimationFrame(() => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return

            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          })
        })
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
    )

    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])

  return rootRef
}
