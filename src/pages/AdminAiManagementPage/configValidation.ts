import type {
  AdminAiConfig,
  AdminAiCurrentConfig,
  AdminAiProvider,
  AdminAiSupportedModel,
} from '../../types/admin.types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function isAdminAiProvider(value: unknown): value is AdminAiProvider {
  return value === 'GEMINI' || value === 'OPENAI'
}

function isSupportedModel(value: unknown): value is AdminAiSupportedModel {
  return (
    isRecord(value) &&
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.name) &&
    typeof value.isDefault === 'boolean'
  )
}

function isCurrentConfig(value: unknown): value is AdminAiCurrentConfig {
  if (!isRecord(value)) return false
  const { activeProvider, geminiModel, openAiModel, updatedByUserId, updatedAt } = value
  return (
    isAdminAiProvider(activeProvider) &&
    isNonEmptyString(geminiModel) &&
    isNonEmptyString(openAiModel) &&
    (updatedByUserId === null || updatedByUserId === undefined || typeof updatedByUserId === 'string') &&
    (updatedAt === null || updatedAt === undefined || typeof updatedAt === 'string')
  )
}

export function isValidAdminAiConfig(value: unknown): value is AdminAiConfig {
  if (!isRecord(value)) return false
  if (!isCurrentConfig(value.currentConfig)) return false
  if (!isRecord(value.supportedModels)) return false
  const { GEMINI, OPENAI } = value.supportedModels
  return (
    Array.isArray(GEMINI) &&
    GEMINI.every(isSupportedModel) &&
    Array.isArray(OPENAI) &&
    OPENAI.every(isSupportedModel)
  )
}

export function parseAdminAiConfig(value: unknown): AdminAiConfig | null {
  return isValidAdminAiConfig(value) ? value : null
}
