// Rules shared by the options form (which fields are offered) and the API (which fields are accepted).

// Only plain text columns can hold or produce a slug.
export const SUPPORTED_TYPES = ['string', 'text']

// Fields whose value Directus fills in on its own, or which store secrets.
const UNSUPPORTED_SPECIALS = ['uuid', 'hash', 'conceal', 'user-created', 'user-updated', 'role-created', 'role-updated']

// The subset of a field that the rules read. It fits both the app's field store and the API schema overview.
export type FieldInfo = {
  field: string
  type: string
  special?: string[] | null
  isPrimaryKey: boolean
  isForeignKey: boolean
}

// Returns why the field cannot be used, or null when it can.
export function unsupportedReason(field: FieldInfo): string | null {
  if (!SUPPORTED_TYPES.includes(field.type)) return `its type is ${field.type}, only string and text are supported`
  if (field.isPrimaryKey) return 'it is the primary key'
  if (field.isForeignKey) return 'it is a relation (foreign key)'

  const special = (field.special ?? []).find((value) => UNSUPPORTED_SPECIALS.includes(value))
  if (special) return `Directus fills it in itself (${special})`

  return null
}

export { slugify } from './slugify'
