import { defineOperationApi } from '@directus/extensions-sdk'
import type { SchemaOverview } from '@directus/types'
import { slugify, unsupportedReason } from './lib/fields'
import { hasTemplateValues, renderTemplate, templateFields } from './lib/template'
import { fieldRelation, pathError, resolveTemplateValues, type ResolveContext } from './lib/resolve'

type Options = {
  source_collection?: string | null
  template?: string | null
  // Replaced by template. Still read so flows saved before the template option keep working.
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
  const { destination_field: destination } = options
  const template = options.template?.trim() || (options.source_field ? `{{${options.source_field}}}` : '')
  const paths = templateFields(template)
  // The fields of the item itself that the template reads, directly or through a relation
  const fields = [...new Set(paths.map((path) => path.split('.')[0]!))]
  const collectionSchema = schema.collections[collection]

  if (!collectionSchema) throw new Error(`Slug Generator: collection "${collection}" does not exist`)
  if (fields.length === 0) throw new Error('Slug Generator: the template must use at least one field, for example {{title}}')
  if (!destination) throw new Error('Slug Generator: choose a destination field')
  if (fields.includes(destination)) throw new Error('Slug Generator: the template cannot use the destination field')

  for (const path of paths) {
    const error = pathError(schema, collection, path)
    if (error) throw new Error(`Slug Generator: the template cannot use ${path}: ${error}`)
  }

  const field = collectionSchema.fields[destination]
  if (!field) throw new Error(`Slug Generator: field "${collection}.${destination}" does not exist`)

  const reason = unsupportedReason({
    field: destination,
    type: field.type,
    special: field.special,
    isPrimaryKey: collectionSchema.primary === destination,
    isForeignKey: schema.relations.some((relation) => relation.collection === collection && relation.field === destination),
  })

  if (reason) throw new Error(`Slug Generator: "${collection}.${destination}" cannot be used because ${reason}`)

  return { template, paths, fields, destination, primaryKey: collectionSchema.primary }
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
  const { template, paths, fields, destination, primaryKey } = validateOptions(options, collection, schema)
  const context: ResolveContext = { schema, database, services }
  const keys = Array.isArray(body.keys) ? body.keys : []
  // A "regenerate" checkbox on the confirmation dialog wins over the operation setting
  const regenerate = typeof body.regenerate === 'boolean' ? body.regenerate : options.regenerate === true
  const unique = options.unique !== false
  const result: ManualResult = { collection, updated: 0, unchanged: 0, skipped: [] }

  if (keys.length === 0) return result

  const rows: Record<string, any>[] = await database(collection).whereIn(primaryKey, keys).select(primaryKey, destination)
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

    const values = await resolveTemplateValues(context, collection, row[primaryKey], paths)
    let slug = hasTemplateValues(template, values) ? slugify(renderTemplate(template, values), maxLength) : ''

    if (!slug) {
      result.skipped.push({ key, reason: `${fields.join(', ')} ${fields.length === 1 ? 'is' : 'are'} empty` })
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

    // Another collection of the same flow, or not an item event: pass the payload on untouched
    if (!isPayload(payload) || !trigger.collection || trigger.collection !== options.source_collection) return payload

    const collection: string = trigger.collection

    const event = trigger.event ?? ''
    const isCreate = event.endsWith('items.create')
    const isUpdate = event.endsWith('items.update')

    if (!isCreate && !isUpdate) return payload

    const schema = await getSchema()
    const { template, paths, fields, destination, primaryKey } = validateOptions(options, collection, schema)
    const context: ResolveContext = { schema, database, services }
    const keys = isUpdate ? (trigger.keys ?? []) : []
    const unique = options.unique !== false

    // The values the template is rendered with, keyed by path
    let values: Record<string, unknown> | null = null

    // Reads the template values from the payload, and from the saved item (and its related items) for the
    // fields that the payload leaves out
    async function readValues(): Promise<Record<string, unknown> | null> {
      if (!isPayload(payload)) return null

      let item: Record<string, unknown> = payload

      if (isUpdate && keys.length === 1) {
        item = { ...payload, [primaryKey]: keys[0] }
      } else if (isUpdate) {
        // Several items saved at once can hold different values, and they all get the same payload, so the
        // payload has to hold every value and cannot add to the related items each of them already has
        const complete = fields.every((name) => name in payload && fieldRelation(schema, collection, name)?.type !== 'o2m')
        if (!complete) return null
      }

      return resolveTemplateValues(context, collection, item, paths)
    }

    let text: string | null = null

    if (hasText(payload[destination])) {
      // A slug typed in by hand wins, it is only cleaned up
      text = payload[destination]
    } else if (isCreate) {
      values = await readValues()
    } else {
      const templateChanged = fields.some((name) => name in payload)
      const destinationCleared = destination in payload

      if (!templateChanged && !destinationCleared) return payload

      if (unique && keys.length !== 1) {
        log.info(`Slug Generator: ${collection} update of ${keys.length} items skipped, one slug cannot be shared by several items`)
        return payload
      }

      if (templateChanged && !destinationCleared && !options.regenerate) {
        // Only items without a slug get one, existing links keep working
        const withSlug = await database(collection)
          .whereIn(primaryKey, keys)
          .whereNotNull(destination)
          .whereNot(destination, '')
          .first(primaryKey)

        if (withSlug) return payload
      }

      values = await readValues()

      if (!values) {
        log.info(`Slug Generator: ${collection} update of ${keys.length} items skipped, the template uses fields that are not in the update, or to-many relations`)
        return payload
      }
    }

    if (text === null && values && hasTemplateValues(template, values)) text = renderTemplate(template, values)
    if (text === null) return payload

    const maxLength = await readMaxLength(database, collection, destination)
    let slug = slugify(text, maxLength)

    // A hand typed slug with nothing usable in it falls back to the template
    if (!slug && text === payload[destination]) {
      values = await readValues()
      if (values && hasTemplateValues(template, values)) slug = slugify(renderTemplate(template, values), maxLength)
    }

    if (!slug) return payload

    if (unique) slug = await makeUnique(database, collection, destination, primaryKey, slug, keys, maxLength)

    return { ...payload, [destination]: slug }
  },
})
