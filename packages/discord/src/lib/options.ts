import { invalidOption } from './errors'

/*
 * True for values that carry no data. Directus renders flow data that doesn't
 * exist, e.g. `{{ $last.channel_id }}` when there is none, as the text
 * "undefined" (and empty fields as "null" or ""), so those count as blank too.
 */
export function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value !== 'string') return false
  const text = value.trim()
  return text === '' || text === 'undefined' || text === 'null'
}

export function toText(value: unknown): string | undefined {
  if (isBlank(value)) return undefined
  return String(value).trim()
}

export function requireText(value: unknown, field: string): string {
  const text = toText(value)
  if (!text) throw invalidOption(`${field} is required.`)
  return text
}

/*
 * Discord IDs (snowflakes) are 17 to 20 digit numbers. They are kept as text
 * because they don't fit in a JavaScript number.
 * Example: "1234567890123456789"
 */
export function toId(value: unknown, field: string): string | undefined {
  const text = toText(value)
  if (!text) return undefined
  if (!/^\d{17,20}$/.test(text)) {
    throw invalidOption(`${field} "${text}" is not a Discord ID. Copy it with Developer Mode on (right click > Copy ID).`)
  }
  return text
}

export function requireId(value: unknown, field: string): string {
  const id = toId(value, field)
  if (!id) throw invalidOption(`${field} is required.`)
  return id
}

// Comma separated IDs, e.g. "111...,222..." -> ["111...", "222..."]
export function toIdList(value: unknown, field: string): string[] | undefined {
  if (isBlank(value)) return undefined
  const items = Array.isArray(value) ? value : String(value).split(',')
  const ids = items.map((item) => requireId(item, field))
  return ids.length > 0 ? ids : undefined
}

export function toInteger(value: unknown, field: string, min: number, max: number): number | undefined {
  if (isBlank(value)) return undefined
  const number = Number(value)
  if (!Number.isInteger(number) || number < min || number > max) {
    throw invalidOption(`${field} must be a whole number from ${min} to ${max}.`)
  }
  return number
}

export function toBoolean(value: unknown): boolean {
  return value === true || value === 'true'
}

// Directus may hand JSON options over as parsed values or as a string.
export function toJson(value: unknown, field: string): unknown {
  if (isBlank(value)) return undefined
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    throw invalidOption(`${field} is not valid JSON.`)
  }
}

// A single object is accepted too and wrapped, e.g. one embed.
export function toObjectArray(value: unknown, field: string): Record<string, unknown>[] | undefined {
  const parsed = toJson(value, field)
  if (parsed === undefined) return undefined
  const items = Array.isArray(parsed) ? parsed : [parsed]
  const allObjects = items.every((item) => typeof item === 'object' && item !== null && !Array.isArray(item))
  if (!allObjects) throw invalidOption(`${field} must be a JSON object or an array of objects.`)
  return items as Record<string, unknown>[]
}
