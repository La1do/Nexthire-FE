export const TEMPLATE_KEY_MAX_LENGTH = 80
export const TEMPLATE_KEY_SUFFIX_LENGTH = 6
export const DEFAULT_TEMPLATE_KEY_PREFIX = 'cv-template'

const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const KEY_SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
const KEY_SUFFIX_TAIL_PATTERN = new RegExp(`-([a-z0-9]{${TEMPLATE_KEY_SUFFIX_LENGTH},})$`)

export function slugifyTemplateKey(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')

  return normalized.slice(0, TEMPLATE_KEY_MAX_LENGTH).replace(/-+$/g, '')
}

export function isValidTemplateKey(key: string): boolean {
  const trimmed = key.trim()
  return trimmed.length > 0 && trimmed.length <= TEMPLATE_KEY_MAX_LENGTH && KEY_PATTERN.test(trimmed)
}

export function createTemplateKeySuffix(length = TEMPLATE_KEY_SUFFIX_LENGTH): string {
  const targetLength = Math.max(1, Math.min(length, TEMPLATE_KEY_MAX_LENGTH))
  const cryptoObj = globalThis.crypto

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const alphabetLength = KEY_SUFFIX_ALPHABET.length
    const maxValidByte = 256 - (256 % alphabetLength)
    let result = ''

    while (result.length < targetLength) {
      const bytes = new Uint8Array((targetLength - result.length) * 2)
      cryptoObj.getRandomValues(bytes)
      for (let index = 0; index < bytes.length && result.length < targetLength; index += 1) {
        const byte = bytes[index]
        if (byte < maxValidByte) {
          result += KEY_SUFFIX_ALPHABET[byte % alphabetLength]
        }
      }
    }

    return result
  }

  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    let result = ''
    while (result.length < targetLength) {
      result += cryptoObj.randomUUID().toLowerCase().replace(/[^a-z0-9]/g, '')
    }
    return result.slice(0, targetLength)
  }

  let fallback = ''
  while (fallback.length < targetLength) {
    // Keep randomness first: truncating a timestamp prefix repeats for nearby calls.
    fallback += `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }
  return fallback.slice(0, targetLength)
}

export function buildTemplateKey(prefixInput: string, suffix: string): string {
  const safeSuffix =
    suffix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, TEMPLATE_KEY_MAX_LENGTH) || createTemplateKeySuffix()

  const maxPrefixLength = TEMPLATE_KEY_MAX_LENGTH - safeSuffix.length - 1
  if (maxPrefixLength <= 0) {
    return safeSuffix.slice(0, TEMPLATE_KEY_MAX_LENGTH)
  }

  const rawPrefix = slugifyTemplateKey(prefixInput) || DEFAULT_TEMPLATE_KEY_PREFIX
  let boundedPrefix = rawPrefix.slice(0, maxPrefixLength).replace(/-+$/g, '')
  if (!boundedPrefix) {
    boundedPrefix = DEFAULT_TEMPLATE_KEY_PREFIX.slice(0, maxPrefixLength).replace(/-+$/g, '')
  }

  return boundedPrefix ? `${boundedPrefix}-${safeSuffix}` : safeSuffix
}

export function generateTemplateKey(prefixInput = ''): string {
  return buildTemplateKey(prefixInput, createTemplateKeySuffix())
}

export function extractTemplateKeySuffix(key: string): string {
  const match = KEY_SUFFIX_TAIL_PATTERN.exec(key.trim().toLowerCase())
  if (match?.[1]) {
    return match[1]
  }
  return createTemplateKeySuffix()
}
