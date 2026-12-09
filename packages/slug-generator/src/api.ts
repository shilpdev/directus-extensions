import { defineOperationApi } from '@directus/extensions-sdk'
import type { SchemaOverview } from '@directus/types'
import { slugify, unsupportedReason } from './lib/fields'

type Options = {
  source_collection?: string | null
  source_field?: string | null
  destination_field?: string | null
  regenerate?: boolean
  unique?: boolean
}

type Payload = Record<string, unknown>

// What a Filter (Blocking) event trigger passes to the flow as $trigger.
type FilterTrigger = {
  event?: string
  collection?: string
  payload?: unknown
  keys?: (string | number)[]
}

// What a manual trigger passes as $trigger.body: the collection and the selected items, plus the values of the
// confirmation dialog fields.
type ManualBody = {
  collection: string
  keys?: (string | number)[]
  regenerate?: unknown
}

type ManualResult = {
  collection: string
  updated: number
  unchanged: number
  skipped: { key: string | number; reason: string }[]
}

type Database = any

type Logger = { info: (message: string) => void }

function isPayload(value: unknown): value is Payload {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

// One flow can chain an operation per collection. The first one gets the trigger, later ones get the payload the
// previous operation returned, so changes made earlier in the chain are kept.
function currentPayload(data: Record<string, unknown>, trigger: FilterTrigger): unknown {
  const last = data['$last']
  return last !== trigger && isPayload(last) ? last : trigger.payload
}

function validateOptions(options: Options, collection: string, schema: SchemaOverview) {
  const { source_field: source, destination_field: destination } = options
  const collectionSchema = schema.collections[collection]

  if (!collectionSchema) throw new Error(`Slug Generator: collection "${collection}" does not exist`)
  if (!source || !destination) throw new Error('Slug Generator: choose a source and a destination field')
  if (source === destination) throw new Error('Slug Generator: the source and destination fields must be different')

  for (const name of [source, destination]) {
    const field = collectionSchema.fields[name]
    if (!field) throw new Error(`Slug Generator: field "${collection}.${name}" does not exist`)

    const reason = unsupportedReason({
      field: name,
      type: field.type,
      special: field.special,
      isPrimaryKey: collectionSchema.primary === name,
      isForeignKey: schema.relations.some((relation) => relation.collection === collection && relation.field === name),
    })

    if (reason) throw new Error(`Slug Generator: "${collection}.${name}" cannot be used because ${reason}`)
  }

  return { source, destination, primaryKey: collectionSchema.primary }
}

async function readMaxLength(database: Database, collection: string, field: string): Promise<number | null> {
  try {
    const column = await database(collection).columnInfo(field)
    return typeof column?.maxLength === 'number' ? column.maxLength : null
  } catch {
    return null
  }
}

// Appends -2, -3 … until no other item uses the slug. The items being saved are not counted.
async function makeUnique(
  database: Database,
  collection: string,
  field: string,
  primaryKey: string,
  slug: string,
  ownKeys: (string | number)[],
  maxLength: number | null,
): Promise<string> {
  const rows: Record<string, string>[] = await database(collection)
    .select(field)
    .where((query: any) => query.where(field, slug).orWhere(field, 'like', `${slug}-%`))
    .modify((query: any) => {
      if (ownKeys.length > 0) query.whereNotIn(primaryKey, ownKeys)
    })

  const taken = new Set(rows.map((row) => row[field]))
  if (!taken.has(slug)) return slug

  for (let number = 2; ; number++) {
    const suffix = `-${number}`
    const base = maxLength ? slugify(slug, maxLength - suffix.length) : slug
    const candidate = `${base}${suffix}`

    if (!taken.has(candidate)) return candidate
  }
}

function manualBody(trigger: Record<string, unknown>): ManualBody | null {
  const body = trigger['body']
  if (trigger['event'] || !isPayload(body) || typeof body['collection'] !== 'string') return null
  return body as ManualBody
}

// Manual trigger: the slug of every selected item is generated and saved, one item after the other so the
// uniqueness check sees the slugs saved before it.
async function generateForSelection(
  options: Options,
  body: ManualBody,
  { database, getSchema, services, accountability }: { database: Database; getSchema: () => Promise<SchemaOverview>; services: any; accountability: unknown },
): Promise<ManualResult> {
  const collection = body.collection
  const schema = await getSchema()
  const { source, destination, primaryKey } = validateOptions(options, collection, schema)
  const keys = Array.isArray(body.keys) ? body.keys : []
  // A "regenerate" checkbox on the confirmation dialog wins over the operation setting
  const regenerate = typeof body.regenerate === 'boolean' ? body.regenerate : options.regenerate === true
  const unique = options.unique !== false
  const result: ManualResult = { collection, updated: 0, unchanged: 0, skipped: [] }

  if (keys.length === 0) return result

  const rows: Record<string, any>[] = await database(collection).whereIn(primaryKey, keys).select(primaryKey, source, destination)
  const maxLength = await readMaxLength(database, collection, destination)
  // Saved through the items service so permissions, revisions and the other flows and hooks apply
  const itemsService = new services.ItemsService(collection, { schema, accountability, knex: database })

  for (const key of keys) {
    const row = rows.find((candidate) => String(candidate[primaryKey]) === String(key))

    if (!row) {
      result.skipped.push({ key, reason: 'not found' })
      continue
    }

    if (!regenerate && hasText(row[destination])) {
      result.unchanged++
      continue
    }

    let slug = hasText(row[source]) ? slugify(row[source], maxLength) : ''

    if (!slug) {
      result.skipped.push({ key, reason: `${source} is empty` })
      continue
    }

    if (unique) slug = await makeUnique(database, collection, destination, primaryKey, slug, [row[primaryKey]], maxLength)

    if (slug === row[destination]) {
      result.unchanged++
      continue
    }

    await itemsService.updateOne(row[primaryKey], { [destination]: slug })
    result.updated++
  }

  return result
}

export default defineOperationApi<Options>({
  id: 'slug-generator',
  handler: async (options, { data, database, getSchema, logger, services, accountability }) => {
    const log = logger as Logger
    const trigger = (data['$trigger'] ?? {}) as FilterTrigger
    const manual = manualBody(trigger as Record<string, unknown>)

    if (manual) {
      // Another collection of the same flow: pass on what the previous operation returned
      if (manual.collection !== options.source_collection) return data['$last']
      return generateForSelection(options, manual, { database, getSchema, services, accountability })
    }
    const payload = currentPayload(data, trigger)
    const collection = trigger.collection

    // Another collection of the same flow, or not an item event: pass the payload on untouched
    if (!isPayload(payload) || !collection || collection !== options.source_collection) return payload

    const event = trigger.event ?? ''
    const isCreate = event.endsWith('items.create')
    const isUpdate = event.endsWith('items.update')

    if (!isCreate && !isUpdate) return payload

    const { source, destination, primaryKey } = validateOptions(options, collection, await getSchema())
    const keys = isUpdate ? (trigger.keys ?? []) : []
    const unique = options.unique !== false

    let text: string | null = null

    if (hasText(payload[destination])) {
      // A slug typed in by hand wins, it is only cleaned up
      text = payload[destination]
    } else if (isCreate) {
      if (hasText(payload[source])) text = payload[source]
    } else {
      const sourceChanged = source in payload
      const destinationCleared = destination in payload

      if (!sourceChanged && !destinationCleared) return payload

      if (unique && keys.length !== 1) {
        log.info(`Slug Generator: ${collection} update of ${keys.length} items skipped, one slug cannot be shared by several items`)
        return payload
      }

      if (sourceChanged && !destinationCleared && !options.regenerate) {
        // Only items without a slug get one, existing links keep working
        const withSlug = await database(collection)
          .whereIn(primaryKey, keys)
          .whereNotNull(destination)
          .whereNot(destination, '')
          .first(primaryKey)

        if (withSlug) return payload
      }

      if (sourceChanged) {
        if (hasText(payload[source])) text = payload[source]
      } else if (keys.length === 1) {
        const item = await database(collection).where(primaryKey, keys[0]).first(source)
        if (hasText(item?.[source])) text = item[source]
      }
    }

    if (text === null) return payload

    const maxLength = await readMaxLength(database, collection, destination)
    let slug = slugify(text, maxLength)

    // A hand typed slug with nothing usable in it falls back to the source field
    if (!slug && text === payload[destination] && hasText(payload[source])) {
      slug = slugify(payload[source], maxLength)
    }

    if (!slug) return payload

    if (unique) slug = await makeUnique(database, collection, destination, primaryKey, slug, keys, maxLength)

    return { ...payload, [destination]: slug }
  },
})
