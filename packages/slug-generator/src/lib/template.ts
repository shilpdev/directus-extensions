// Templates use the Directus display template syntax: "{{title}} {{city.name}}". Directus renders every {{ … }} in an
// operation's options against the flow's data before the operation runs, so a template saved as "{{title}}" would
// reach the API as "undefined". It is saved as "[[title]]" instead, which Directus leaves alone, and shown as
// "{{title}}" in the options form.

const FIELD_PATTERN = /\{\{\s*(.*?)\s*\}\}/g
const STORED_FIELD_PATTERN = /\[\[\s*(.*?)\s*\]\]/g

export function toStoredTemplate(template: string | null | undefined): string | null {
  if (!template) return null

  return template
    .replace(FIELD_PATTERN, (_match, path: string) => `[[${path}]]`)
    // A {{ left without its }} would make Directus fail to run the operation. Braces never reach a slug anyway.
    .replace(/\{\{+/g, '{')
}

export function fromStoredTemplate(template: string | null | undefined): string | null {
  if (!template) return null
  return template.replace(STORED_FIELD_PATTERN, (_match, path: string) => `{{${path}}}`)
}

// The paths a template refers to ("title", "city.name"), in order and without duplicates.
export function templatePaths(template: string | null | undefined): string[] {
  if (!template) return []
  const paths = [...template.matchAll(FIELD_PATTERN)].map((match) => match[1] ?? '').filter((path) => path !== '')
  return [...new Set(paths)]
}

// The fields of the item itself that a template reads, directly or through a relation ("city" for "city.name").
export function templateFields(template: string | null | undefined): string[] {
  return [...new Set(templatePaths(template).map((path) => path.split('.')[0]!))]
}

// Every value is trimmed, so spaces around a field's value never reach the slug.
function toText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString()
  // The values of a to-many path, such as the names of every tag, are joined with spaces
  if (Array.isArray(value)) return value.map(toText).filter((text) => text !== '').join(' ')
  // null and objects (JSON values) add nothing to a slug
  return ''
}

// Fills the template in with the value of each path. Paths without a value are left empty.
export function renderTemplate(template: string, values: Record<string, unknown>): string {
  return template.replace(FIELD_PATTERN, (_match, path: string) => toText(values[path]))
}

// True when at least one path of the template has a value, so the slug is not made of the fixed text only.
export function hasTemplateValues(template: string, values: Record<string, unknown>): boolean {
  return templatePaths(template).some((path) => toText(values[path]) !== '')
}
