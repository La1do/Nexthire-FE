import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { adminQueryKeys } from '../../hooks/adminQueryKeys'
import { adminCvTemplatePresetsService } from '../../services/admin/adminCvTemplatePresets.service'
import type { CanvasDocument } from '../CvBuilderPage/canvas/canvas.types'
import type { AdminCvTemplatePreset } from '../../types/cvTemplatePreset.types'

type QueueTask<T> = {
  run: () => Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

export function createConcurrencyQueue(maxConcurrent = 3) {
  let active = 0
  const pending: Array<QueueTask<unknown>> = []

  const drain = () => {
    while (active < maxConcurrent && pending.length > 0) {
      const next = pending.shift()
      if (!next) {
        return
      }
      active += 1
      next
        .run()
        .then(
          (result) => next.resolve(result),
          (error) => next.reject(error),
        )
        .finally(() => {
          active -= 1
          drain()
        })
    }
  }

  return function enqueue<T>(run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      pending.push({
        run,
        resolve: resolve as (value: unknown) => void,
        reject,
      })
      drain()
    })
  }
}

const sharedDetailQueue = createConcurrencyQueue(3)

export type LazyPresetCanvasState = {
  canvas: CanvasDocument | null
  status: 'idle' | 'loading' | 'ready' | 'empty' | 'error'
  retry: () => void
}

export function useLazyPresetCanvas(params: {
  presetId: string
  initialCanvas: CanvasDocument | null
  needsCanvas: boolean
  inView: boolean
}): LazyPresetCanvasState {
  const { presetId, initialCanvas, needsCanvas, inView } = params
  const queryClient = useQueryClient()
  const mountedRef = useRef(true)
  const [retryCount, setRetryCount] = useState(0)

  const cachedPreset = queryClient.getQueryData<AdminCvTemplatePreset>(
    adminQueryKeys.cvTemplatePresetDetail(presetId),
  )
  const resolvedInitialCanvas =
    initialCanvas ?? cachedPreset?.canvas ?? null

  const [canvas, setCanvas] = useState<CanvasDocument | null>(resolvedInitialCanvas)
  const [status, setStatus] = useState<LazyPresetCanvasState['status']>(() => {
    if (!needsCanvas) return 'idle'
    if (resolvedInitialCanvas?.pages?.length) return 'ready'
    if (resolvedInitialCanvas) return 'empty'
    return 'idle'
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!needsCanvas) {
      return
    }

    const fromPropsOrCache =
      initialCanvas ??
      queryClient.getQueryData<AdminCvTemplatePreset>(
        adminQueryKeys.cvTemplatePresetDetail(presetId),
      )?.canvas ??
      null

    if (fromPropsOrCache) {
      setCanvas(fromPropsOrCache)
      setStatus(fromPropsOrCache.pages?.length ? 'ready' : 'empty')
      return
    }

    if (!inView) {
      return
    }

    let cancelled = false
    setStatus('loading')

    sharedDetailQueue(() =>
      queryClient.fetchQuery({
        queryKey: adminQueryKeys.cvTemplatePresetDetail(presetId),
        queryFn: () => adminCvTemplatePresetsService.get(presetId),
        staleTime: 5 * 60_000,
      }),
    )
      .then((detail) => {
        if (cancelled || !mountedRef.current) {
          return
        }
        const loadedCanvas = detail.canvas ?? null
        setCanvas(loadedCanvas)
        setStatus(loadedCanvas?.pages?.length ? 'ready' : 'empty')
      })
      .catch(() => {
        if (cancelled || !mountedRef.current) {
          return
        }
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [inView, initialCanvas, needsCanvas, presetId, queryClient, retryCount])

  const retry = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: adminQueryKeys.cvTemplatePresetDetail(presetId),
    })
    setRetryCount((count) => count + 1)
  }, [presetId, queryClient])

  return {
    canvas,
    status,
    retry,
  }
}
