// Reads the values of template paths such as "title", "author.name" (many-to-one) or "tags.tags_id.name"
// (many-to-many through its junction collection), for an item that may not be saved yet.
import type { Relation, SchemaOverview } from '@directus/types'

type Item = Record<string, unknown>
type Key = string | number

export type ResolveContext = {
  schema: SchemaOverview
  database: any
  services: any
}

// The relation that a field of a collection follows, if any.
export type FieldRelation =
  | { type: 'm2o'; related: string }
  | { type: 'o2m'; related: string; foreignKey: string; sortField: string | null }
  | { type: 'm2a' }

export function fieldRelation(schema: SchemaOverview, collection: string, field: string): FieldRelation | null {
  const many = schema.relations.find((relation) => relation.collection === collection && relation.field === field)

  if (many) {
    if (!many.related_collection) return { type: 'm2a' }
    return { type: 'm2o', related: many.related_collection }
  }

  const one = schema.relations.find(
    (relation: Relation) => relation.related_collection === collection && relation.meta?.one_field === field,
  )

  if (one) return { type: 'o2m', related: one.collection, foreignKey: one.field, sortField: one.meta?.sort_field ?? null }

  return null
}

// Returns why a template path cannot be used, or null when it can.
export function pathError(schema: SchemaOverview, collection: string, path: string): string | null {
  const segments = path.split('.')
  let current = collection

  for (const [index, segment] of segments.entries()) {
    const field = schema.collections[current]?.fields[segment]
    if (!field) return `field "${[current, segment].join('.')}" does not exist`

    const relation = fieldRelation(schema, current, segment)
    const isLast = index === segments.length - 1

    if (relation?.type === 'm2a') return `"${path}" goes through a many-to-any relation, which is not supported`

    if (isLast) {
      if (field.type === 'alias' && !relation) return `"${path}" holds no value`
      return null
    }

    if (!relation) return `"${segments.slice(0, index + 1).join('.')}" is not a relation, so "${path}" cannot be read`

    current = relation.related
  }

  return null
}

function isItem(value: unknown): value is Item {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
}

function isKey(value: unknown): value is Key {
  return typeof value === 'string' || typeof value === 'number'
}

// Follows a path through data that is already read, such as the result of readOne.
function walk(value: unknown, segments: string[]): unknown[] {
  if (Array.isArray(value)) return value.flatMap((entry) => walk(entry, segments))
  if (segments.length === 0) return value === null || value === undefined ? [] : [value]
  if (!isItem(value)) return []

  const [segment, ...rest] = segments
  return walk(value[segment!], rest)
}

// Reads the rest of the path from the saved item. Without an accountability the items service reads with full
// access, like the other reads of this operation, and it handles every kind of relation.
async function readSaved(context: ResolveContext, collection: string, key: Key, segments: string[]): Promise<unknown[]> {
  const itemsService = new context.services.ItemsService(collection, { schema: context.schema, knex: context.database })

  try {
    const item = await itemsService.readOne(key, { fields: [segments.join('.')] })
    return walk(item, segments)
  } catch {
    return []
  }
}

// The related items an o2m field holds after the save. A payload can hold the full list (an array) or the changes
// to make ({ create, update, delete }).
async function o2mEntries(
  context: ResolveContext,
  relation: Extract<FieldRelation, { type: 'o2m' }>,
  parentKey: Key | null,
  value: unknown,
): Promise<unknown[]> {
  if (Array.isArray(value)) return value
  if (!isItem(value)) return []

  const relatedKey = context.schema.collections[relation.related]!.primary
  const deleted = new Set((Array.isArray(value['delete']) ? value['delete'] : []).map(String))
  const updated = (Array.isArray(value['update']) ? value['update'] : []).filter(isItem)
  const created = Array.isArray(value['create']) ? value['create'] : []

  let saved: Key[] = []

  if (parentKey !== null) {
    saved = await context.database(relation.related)
      .where(relation.foreignKey, parentKey)
      .orderBy(relation.sortField ?? relatedKey)
      .pluck(relatedKey)
  }

  const entries: unknown[] = saved
    .filter((key) => !deleted.has(String(key)))
    .map((key) => updated.find((entry) => String(entry[relatedKey]) === String(key)) ?? key)

  return [...entries, ...created]
}

// The values of a path for one item. The item is a primary key (a saved item), or an object that holds the
// changed fields, plus its primary key when it is saved.
async function resolvePath(context: ResolveContext, collection: string, item: unknown, segments: string[]): Promise<unknown[]> {
  if (segments.length === 0) return item === null || item === undefined ? [] : [item]

  const primaryKey = context.schema.collections[collection]?.primary
  const [segment, ...rest] = segments as [string, ...string[]]
  const key = isKey(item) ? item : isItem(item) && primaryKey && isKey(item[primaryKey]) ? item[primaryKey] : null

  // Not changed in the payload: read from the saved item
  if (!isItem(item) || !(segment in item)) {
    return key === null ? [] : readSaved(context, collection, key, segments)
  }

  const value = item[segment]
  const relation = fieldRelation(context.schema, collection, segment)

  if (!relation) return rest.length === 0 ? walk(value, []) : []
  if (relation.type === 'm2a') return []
  if (relation.type === 'm2o') return resolvePath(context, relation.related, value, rest)

  const entries = await o2mEntries(context, relation, key, value)
  const values = await Promise.all(entries.map((entry) => resolvePath(context, relation.related, entry, rest)))
  return values.flat()
}

// The values of every path, keyed by path, ready for renderTemplate.
export async function resolveTemplateValues(
  context: ResolveContext,
  collection: string,
  item: unknown,
  paths: string[],
): Promise<Record<string, unknown[]>> {
  const values = await Promise.all(paths.map((path) => resolvePath(context, collection, item, path.split('.'))))
  return Object.fromEntries(paths.map((path, index) => [path, values[index]!]))
}
