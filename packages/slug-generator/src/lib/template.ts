// Templates use the Directus display template syntax: "{{title}} {{city}}".

const FIELD_PATTERN = /\{\{\s*(.*?)\s*\}\}/g

// The field names a template refers to, in order and without duplicates.
export function templateFields(template: string | null | undefined): string[] {
  if (!template) return []
  const names = [...template.matchAll(FIELD_PATTERN)].map((match) => match[1] ?? '').filter((name) => name !== '')
  return [...new Set(names)]
}

function toText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString()
  // The values of a to-many path, such as the names of every tag, are joined with spaces
  if (Array.isArray(value)) return value.map(toText).filter((text) => text.trim() !== '').join(' ')
  // null and objects (JSON values) add nothing to a slug
  return ''
}

// Fills the template in with the values of each path ("title", "author.name"). Paths without a value are left empty.
export function renderTemplate(template: string, values: Record<string, unknown>): string {
  return template.replace(FIELD_PATTERN, (_match, name: string) => toText(values[name.trim()]))
}

// True when at least one field of the template has a value, so the slug is not made of the fixed text only.
export function hasTemplateValues(template: string, values: Record<string, unknown>): boolean {
  return templateFields(template).some((name) => toText(values[name]).trim() !== '')
}
