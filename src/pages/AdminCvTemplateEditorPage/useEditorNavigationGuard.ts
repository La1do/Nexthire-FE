import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { UNSAFE_NavigationContext } from 'react-router-dom'

let activePopGuard: ((event: PopStateEvent) => void) | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (event) => activePopGuard?.(event), true)
}

export type EditorNavigationGuard = {
  isPromptOpen: boolean
  confirmLeave: () => void
  cancelLeave: () => void
  requestGuardedAction: (action: () => void) => void
  runWithoutGuard: (action: () => void) => void
}

/**
 * BrowserRouter-compatible dirty navigation guard.
 * Uses UNSAFE_NavigationContext + capture-phase popstate + beforeunload
 * without changing the app-wide router architecture.
 */
export function useEditorNavigationGuard(enabled: boolean): EditorNavigationGuard {
  const context = useContext(UNSAFE_NavigationContext)
  const [isPromptOpen, setPromptOpen] = useState(false)
  const pendingActionRef = useRef<(() => void) | null>(null)
  const bypassRef = useRef(false)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  useEffect(() => {
    if (!enabled) {
      setPromptOpen(false)
      pendingActionRef.current = null
      return
    }

    const navigator = context?.navigator
    const origPush = navigator?.push
    const origReplace = navigator?.replace

    const currentLocation = () =>
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : ''

    function targetLocation(to: Parameters<NonNullable<typeof origPush>>[0]) {
      if (typeof to === 'string') {
        const url = new URL(to, window.location.href)
        return `${url.pathname}${url.search}`
      }
      return `${to.pathname ?? window.location.pathname}${to.search ?? ''}`
    }

    const guardedPush: NonNullable<typeof origPush> = (to, state, options) => {
      if (!enabledRef.current || bypassRef.current || targetLocation(to) === currentLocation()) {
        origPush?.call(navigator, to, state, options)
        return
      }
      pendingActionRef.current = () => {
        bypassRef.current = true
        origPush?.call(navigator, to, state, options)
        window.setTimeout(() => {
          bypassRef.current = false
        }, 0)
      }
      setPromptOpen(true)
    }

    const guardedReplace: NonNullable<typeof origReplace> = (to, state, options) => {
      if (!enabledRef.current || bypassRef.current || targetLocation(to) === currentLocation()) {
        origReplace?.call(navigator, to, state, options)
        return
      }
      pendingActionRef.current = () => {
        bypassRef.current = true
        origReplace?.call(navigator, to, state, options)
        window.setTimeout(() => {
          bypassRef.current = false
        }, 0)
      }
      setPromptOpen(true)
    }

    if (navigator) {
      navigator.push = guardedPush
      navigator.replace = guardedReplace
    }

    let currentIndex = window.history.state?.idx as number | undefined
    let restoring = false

    const popGuard = (event: PopStateEvent) => {
      if (restoring) {
        restoring = false
        event.stopImmediatePropagation()
        return
      }
      if (!enabledRef.current || bypassRef.current) {
        currentIndex = event.state?.idx as number | undefined
        return
      }
      const nextIndex = event.state?.idx as number | undefined
      if (
        typeof currentIndex === 'number' &&
        typeof nextIndex === 'number' &&
        nextIndex !== currentIndex
      ) {
        const delta = nextIndex - currentIndex
        event.stopImmediatePropagation()
        restoring = true
        window.history.go(-delta)
        pendingActionRef.current = () => {
          bypassRef.current = true
          window.history.go(delta)
          window.setTimeout(() => {
            bypassRef.current = false
          }, 50)
        }
        setPromptOpen(true)
      }
    }

    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!enabledRef.current || bypassRef.current) {
        return
      }
      event.preventDefault()
      event.returnValue = ''
    }

    activePopGuard = popGuard
    window.addEventListener('beforeunload', beforeUnload)

    return () => {
      if (navigator && origPush && navigator.push === guardedPush) {
        navigator.push = origPush
      }
      if (navigator && origReplace && navigator.replace === guardedReplace) {
        navigator.replace = origReplace
      }
      if (activePopGuard === popGuard) {
        activePopGuard = null
      }
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [context?.navigator, enabled])

  const confirmLeave = useCallback(() => {
    const action = pendingActionRef.current
    pendingActionRef.current = null
    setPromptOpen(false)
    action?.()
  }, [])

  const cancelLeave = useCallback(() => {
    pendingActionRef.current = null
    setPromptOpen(false)
  }, [])

  const requestGuardedAction = useCallback((action: () => void) => {
    if (!enabledRef.current || bypassRef.current) {
      action()
      return
    }
    pendingActionRef.current = () => {
      bypassRef.current = true
      action()
      window.setTimeout(() => {
        bypassRef.current = false
      }, 0)
    }
    setPromptOpen(true)
  }, [])

  const runWithoutGuard = useCallback((action: () => void) => {
    bypassRef.current = true
    try {
      action()
    } finally {
      window.setTimeout(() => {
        bypassRef.current = false
      }, 0)
    }
  }, [])

  return {
    isPromptOpen,
    confirmLeave,
    cancelLeave,
    requestGuardedAction,
    runWithoutGuard,
  }
}
