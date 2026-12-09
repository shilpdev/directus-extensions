export type Row = Record<string, unknown>

export interface Column {
  key: string
  label?: string | null
  type: string
  interface: string
  options: Record<string, unknown>
  width?: number | null
}

// Field types a column can hold. Relational types are left out: a JSON
// value has no relation to load related items from. Hash is left out too:
// Directus hashes on the server only for real fields, not inside JSON.
export const FIELD_TYPES = [
  { text: 'String', value: 'string' },
  { text: 'Text', value: 'text' },
  { text: 'Integer', value: 'integer' },
  { text: 'Big Integer', value: 'bigInteger' },
  { text: 'Float', value: 'float' },
  { text: 'Decimal', value: 'decimal' },
  { text: 'Boolean', value: 'boolean' },
  { text: 'Date', value: 'date' },
  { text: 'Date & Time', value: 'dateTime' },
  { text: 'Time', value: 'time' },
  { text: 'Timestamp', value: 'timestamp' },
  { text: 'JSON', value: 'json' },
  { text: 'CSV', value: 'csv' },
  { text: 'UUID (stored as text, not generated)', value: 'uuid' },
  // Saved by the first version; kept so old columns still show their type.
  { text: 'Select (old: use String + Dropdown)', value: 'select' },
]

const DEFAULT_INTERFACES: Record<string, string> = {
  text: 'input-multiline',
  boolean: 'boolean',
  date: 'datetime',
  dateTime: 'datetime',
  time: 'datetime',
  timestamp: 'datetime',
  json: 'input-code',
  csv: 'tags',
}

export const DEFAULT_COLUMN_WIDTH = 180

export function defaultInterface(type: string) {
  return DEFAULT_INTERFACES[type] ?? 'input'
}

// Columns saved by the first version used number / select types and a
// choices list; map them to the field type + interface setup.
const LEGACY_TYPES: Record<string, string> = { number: 'float' }

export function normalizeColumn(raw: Record<string, unknown>): Column | null {
  const key = typeof raw.key === 'string' ? raw.key : ''
  if (!key) return null

  let type = typeof raw.type === 'string' && raw.type ? raw.type : 'string'
  let iface = typeof raw.interface === 'string' ? raw.interface : ''
  let options = raw.options && typeof raw.options === 'object' ? { ...(raw.options as Record<string, unknown>) } : {}

  if (type === 'select') {
    type = 'string'
    iface ||= 'select-dropdown'
    const choices = Array.isArray(raw.choices) ? raw.choices : []
    options = { choices: choices.map((choice) => ({ text: String(choice), value: choice })), ...options }
  }
  type = LEGACY_TYPES[type] ?? type

  return {
    key,
    label: typeof raw.label === 'string' ? raw.label : null,
    type,
    interface: iface || defaultInterface(type),
    options,
    width: typeof raw.width === 'number' ? raw.width : null,
  }
}

export function inferColumn(rows: Row[], key: string): Column {
  const sample = rows.find((row) => row[key] != null)?.[key]
  let type = 'string'
  if (typeof sample === 'number') type = Number.isInteger(sample) ? 'integer' : 'float'
  else if (typeof sample === 'boolean') type = 'boolean'
  else if (sample !== undefined && typeof sample === 'object') type = 'json'

  return { key, type, interface: defaultInterface(type), options: {} }
}

export function emptyValue(column: Column) {
  return column.type === 'boolean' ? false : null
}
