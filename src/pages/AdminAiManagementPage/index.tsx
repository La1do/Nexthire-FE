import { useMemo, useState } from 'react'
import { useToast } from '../../context'
import { useAdminAiConfig, useAdminAiUsageLogs, useAdminAiUsageSummary, useUpdateAdminAiConfig } from '../../hooks/useAdminAiManagement'
import { useTranslations } from '../../i18n'
import { getApiErrorCode } from '../../lib/api/apiError'
import type { AdminAiUsageLogQuery, UpdateAdminAiConfigPayload } from '../../types/admin.types'
import { LoadingSkeleton } from '../_components/admin/LoadingSkeleton'
import { AdminAiInlineError } from './components/AdminAiInlineError'
import { AdminAiOverview } from './components/AdminAiOverview'
import { AdminAiPageHeader } from './components/AdminAiPageHeader'
import { AdminAiRuntimeConfig } from './components/AdminAiRuntimeConfig'
import { AdminAiUsageLogs } from './components/AdminAiUsageLogs'
import { parseAdminAiConfig } from './configValidation'
import './admin-ai-management-page.css'

const PAGE_SIZE = 20

export function AdminAiManagementPage() {
  const { pages } = useTranslations()
  const content = pages.adminAiManagement
  const toast = useToast()
  const [logFilters, setLogFilters] = useState<AdminAiUsageLogQuery>({ page: 1, limit: PAGE_SIZE })
  const configQuery = useAdminAiConfig()
  const summaryQuery = useAdminAiUsageSummary()
  const logsQuery = useAdminAiUsageLogs(logFilters)
  const updateConfig = useUpdateAdminAiConfig()
  const validConfig = useMemo(() => parseAdminAiConfig(configQuery.data), [configQuery.data])
  const hasConfigError = configQuery.isError || (!configQuery.isPending && !validConfig)
  const total = logsQuery.data?.meta?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const allModels = useMemo(() => validConfig ? [...validConfig.supportedModels.GEMINI, ...validConfig.supportedModels.OPENAI].filter((model, index, list) => list.findIndex((item) => item.id === model.id) === index) : [], [validConfig])

  const save = (payload: UpdateAdminAiConfigPayload) => {
    if (!validConfig) return
    updateConfig.mutate(payload, { onSuccess: () => toast.success(content.config.success), onError: (error) => toast.error(`${content.config.error} (${getApiErrorCode(error) ?? 'COMMON.UNKNOWN_ERROR'})`) })
  }
  const copy = (value: string) => { void navigator.clipboard.writeText(value).then(() => toast.success(content.logs.copied)).catch(() => toast.error(content.config.error)) }
  const isRefreshing = configQuery.isFetching || summaryQuery.isFetching || logsQuery.isFetching
  const refreshAll = () => { void Promise.all([configQuery.refetch(), summaryQuery.refetch(), logsQuery.refetch()]) }
  const status = hasConfigError || summaryQuery.isError || logsQuery.isError ? 'degraded' : validConfig ? 'healthy' : 'unknown'

  return <div className="admin-ai-page">
    <AdminAiPageHeader content={content} isRefreshing={isRefreshing} onRefresh={refreshAll} status={status} />
    <div className="admin-ai-page__notes"><span>{content.notes.newRequests}</span><span>{content.notes.apiKeys}</span></div>
    <div className="admin-ai-page__content">
      <AdminAiOverview config={validConfig ?? undefined} content={content} data={summaryQuery.data} isError={summaryQuery.isError} isLoading={summaryQuery.isPending} onRetry={() => void summaryQuery.refetch()} />
      {configQuery.isPending ? <section className="admin-ai-panel"><LoadingSkeleton ariaLabel={content.config.title} lines={7} /></section> : configQuery.isError || !validConfig ? <section className="admin-ai-panel admin-ai-panel--compact"><AdminAiInlineError actionLabel={content.config.retry} description={content.config.loadErrorDescription} onRetry={() => void configQuery.refetch()} title={content.config.loadErrorTitle} /></section> : <AdminAiRuntimeConfig config={validConfig} content={content} isPending={updateConfig.isPending} onSave={save} />}
      <AdminAiUsageLogs content={content} data={logsQuery.data?.data ?? []} filters={logFilters} isError={logsQuery.isError} isFetching={logsQuery.isFetching} isLoading={logsQuery.isPending} models={allModels} onCopy={copy} onFilterChange={setLogFilters} onPageChange={(page) => setLogFilters((current) => ({ ...current, page }))} onRetry={() => void logsQuery.refetch()} total={total} totalPages={totalPages} />
    </div>
  </div>
}

export default AdminAiManagementPage
