import { useMutation, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { adminQueryKeys } from '../../../hooks/adminQueryKeys'
import { adminCvTemplateDesignsService } from '../../../services/admin/adminCvTemplateDesigns.service'
import {
  isTerminalDesignStatus,
  type CvTemplateDesignJob,
} from '../../../types/cvTemplateDesign.types'

const POLL_INTERVAL_MS = 2000

export type CanvasDesignJobState = {
  job: CvTemplateDesignJob | undefined
  jobId: string | null
  isUploading: boolean
  isRunning: boolean
  uploadError: unknown
  pollError: unknown
  start: (file: File) => void
  retryPoll: () => void
  reset: () => void
}

/**
 * Upload PDF rồi poll job cho tới khi kết thúc hoặc gặp lỗi poll.
 *
 * Bảo vệ stale async bằng sessionNonceRef: nếu admin đổi nguồn, reset hoặc unmount
 * giữa lúc upload/poll đang chạy, kết quả cũ sẽ bị bỏ qua.
 */
export function useCanvasDesignJob(): CanvasDesignJobState {
  const [jobId, setJobId] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<unknown>(null)
  const [pollPausedOnError, setPollPausedOnError] = useState(false)
  const sessionNonceRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      sessionNonceRef.current += 1
    }
  }, [])

  const upload = useMutation({
    mutationFn: (file: File) => adminCvTemplateDesignsService.create(file),
  })

  const jobQuery = useQuery({
    queryKey: adminQueryKeys.cvTemplateDesign(jobId ?? 'none'),
    queryFn: () => adminCvTemplateDesignsService.get(jobId as string),
    enabled: Boolean(jobId),
    retry: false,
    refetchInterval: (query) => {
      if (query.state.status === 'error' || pollPausedOnError) {
        return false
      }
      return isTerminalDesignStatus(query.state.data?.status) ? false : POLL_INTERVAL_MS
    },
    gcTime: 0,
  })

  useEffect(() => {
    if (jobQuery.isError) {
      setPollPausedOnError(true)
    }
  }, [jobQuery.isError])

  const reset = useCallback(() => {
    sessionNonceRef.current += 1
    setJobId(null)
    setUploadError(null)
    setPollPausedOnError(false)
    upload.reset()
  }, [upload])

  const start = useCallback(
    (file: File) => {
      const nonce = sessionNonceRef.current + 1
      sessionNonceRef.current = nonce
      setJobId(null)
      setUploadError(null)
      setPollPausedOnError(false)

      upload.mutate(file, {
        onSuccess: (createdJob) => {
          if (!mountedRef.current || sessionNonceRef.current !== nonce) {
            return
          }
          setJobId(createdJob.id)
        },
        onError: (error) => {
          if (!mountedRef.current || sessionNonceRef.current !== nonce) {
            return
          }
          setUploadError(error)
        },
      })
    },
    [upload],
  )

  const retryPoll = useCallback(() => {
    if (!jobId) {
      return
    }
    setPollPausedOnError(false)
    void jobQuery.refetch()
  }, [jobId, jobQuery])

  const job = jobQuery.data
  const pollError = jobQuery.isError ? jobQuery.error : null
  const isUploading = upload.isPending
  const isRunning =
    isUploading ||
    (Boolean(jobId) && !pollError && !isTerminalDesignStatus(job?.status))

  return {
    job,
    jobId,
    isUploading,
    isRunning,
    uploadError: uploadError ?? upload.error,
    pollError,
    start,
    retryPoll,
    reset,
  }
}
