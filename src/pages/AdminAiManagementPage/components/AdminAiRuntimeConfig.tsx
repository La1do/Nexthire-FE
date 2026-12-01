import { useEffect, useState } from 'react'
import type { AdminAiManagementTranslations } from '../../../i18n/types'
import type { AdminAiConfig, AdminAiProvider, UpdateAdminAiConfigPayload } from '../../../types/admin.types'
import { parseAdminAiConfig } from '../configValidation'

type Props = {
  config: AdminAiConfig
  content: AdminAiManagementTranslations
  isPending: boolean
  onSave: (payload: UpdateAdminAiConfigPayload) => void
}

export function AdminAiRuntimeConfig({ config, content, isPending, onSave }: Props) {
  const validConfig = parseAdminAiConfig(config)
  const [provider, setProvider] = useState<AdminAiProvider>(validConfig?.currentConfig.activeProvider ?? 'GEMINI')
  const [geminiModel, setGeminiModel] = useState(validConfig?.currentConfig.geminiModel ?? '')
  const [openAiModel, setOpenAiModel] = useState(validConfig?.currentConfig.openAiModel ?? '')

  useEffect(() => {
    const nextConfig = parseAdminAiConfig(config)
    if (!nextConfig) return
    setProvider(nextConfig.currentConfig.activeProvider)
    setGeminiModel(nextConfig.currentConfig.geminiModel)
    setOpenAiModel(nextConfig.currentConfig.openAiModel)
  }, [config])

  if (!validConfig) {
    return (
      <section className="admin-ai-panel admin-ai-panel--compact">
        <div className="admin-ai-inline-error" role="alert">
          <span aria-hidden="true">!</span>
          <div>
            <strong>{content.config.loadErrorTitle}</strong>
            <p>{content.config.loadErrorDescription}</p>
          </div>
        </div>
      </section>
    )
  }

  const isDirty = provider !== validConfig.currentConfig.activeProvider || geminiModel !== validConfig.currentConfig.geminiModel || openAiModel !== validConfig.currentConfig.openAiModel
  const parsedUpdatedAt = validConfig.currentConfig.updatedAt ? new Date(validConfig.currentConfig.updatedAt) : null
  const updatedAt = parsedUpdatedAt && !Number.isNaN(parsedUpdatedAt.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(parsedUpdatedAt) : null
  const activeModels = Array.isArray(validConfig.supportedModels[provider]) ? validConfig.supportedModels[provider] : []
  const activeModel = provider === 'GEMINI' ? geminiModel : openAiModel
  const reset = () => {
    setProvider(validConfig.currentConfig.activeProvider)
    setGeminiModel(validConfig.currentConfig.geminiModel)
    setOpenAiModel(validConfig.currentConfig.openAiModel)
  }
  const selectModel = (value: string) => provider === 'GEMINI' ? setGeminiModel(value) : setOpenAiModel(value)
  const submitSave = () => {
    if (!validConfig || !isDirty || isPending) return
    onSave({ activeProvider: provider, geminiModel, openAiModel })
  }

  return <section className="admin-ai-panel admin-ai-config">
    <header className="admin-ai-panel__header"><div><h2>{content.config.title}</h2><p>{content.config.description}</p></div><span className={`admin-ai-provider-pill admin-ai-provider-pill--${provider.toLowerCase()}`}>{provider}</span></header>
    <div className="admin-ai-config__workspace">
      <div><span className="admin-ai-field-label">{content.config.activeProvider}</span><div className="admin-ai-provider-control" role="group" aria-label={content.config.provider}>{(['GEMINI', 'OPENAI'] as const).map((item) => <button aria-pressed={provider === item} className={provider === item ? 'is-active' : ''} key={item} onClick={() => setProvider(item)} type="button">{item === 'GEMINI' ? content.config.gemini : content.config.openAi}</button>)}</div></div>
      <label><span>{content.config.selectedModel}</span><select onChange={(event) => selectModel(event.target.value)} value={activeModel}>{activeModels.map((model) => <option key={model.id} value={model.id}>{model.name}{model.isDefault ? ' · Default' : ''}</option>)}</select></label>
    </div>
    <div className="admin-ai-config__meta">{updatedAt ? <><span>{content.config.updatedAt}: <strong>{updatedAt}</strong></span><span>{content.config.updatedBy}: <strong>{validConfig.currentConfig.updatedByUserId ?? '—'}</strong></span></> : <span>{content.config.neverUpdated}</span>}</div>
    <div className="admin-ai-note-list"><p>{content.notes.newRequests}</p></div>
    <footer><button className="admin-ai-secondary-button" disabled={!isDirty || isPending} onClick={reset} type="button">{content.config.undo}</button><button className="admin-ai-primary-button" disabled={!isDirty || isPending} onClick={submitSave} type="button">{isPending ? content.config.saving : content.config.save}</button></footer>
  </section>
}
