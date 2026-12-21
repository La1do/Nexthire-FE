import axios from 'axios'

export type ApiErrorDetail = {
  field: string
  issue: string
}

export type ApiErrorEnvelope = {
  success: false
  error: {
    code: string
    message: string
    details?: ReadonlyArray<ApiErrorDetail>
  }
  requestId?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (!isRecord(value) || value.success !== false || !isRecord(value.error)) {
    return false
  }

  return typeof value.error.code === 'string'
}

export function getApiErrorEnvelope(error: unknown) {
  if (!axios.isAxiosError(error)) {
    return undefined
  }

  const data = error.response?.data
  return isApiErrorEnvelope(data) ? data : undefined
}

export function getApiErrorCode(error: unknown) {
  return getApiErrorEnvelope(error)?.error.code
}

export function getApiActionErrorMessage(
  error: unknown,
  fallback: string,
  byCode: Readonly<Record<string, string>>,
) {
  const envelope = getApiErrorEnvelope(error)
  if (!envelope || !axios.isAxiosError(error)) return fallback

  const failure = envelope.error
  const localized = byCode[failure.code]
  if (localized) return localized

  // Do not expose exception messages from server-side or upstream failures.
  const status = error.response?.status ?? 0
  if (status < 400 || status >= 500) return fallback

  const issues = Array.isArray(failure.details)
    ? failure.details.flatMap((detail) =>
        typeof detail?.issue === 'string' && detail.issue.trim() ? [detail.issue.trim()] : [],
      )
    : []
  return issues.join('; ') || (typeof failure.message === 'string' && failure.message.trim()) || fallback
}
