<script setup lang="ts">
import { useApi, useStores } from '@directus/extensions-sdk'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { unsupportedReason, type FieldInfo } from './lib/fields'
import { templateFields } from './lib/template'

type Options = {
  source_collection?: string | null
  template?: string | null
  // Replaced by template. Still read so flows saved before the template option keep their setting.
  source_field?: string | null
  destination_field?: string | null
  regenerate?: boolean
  unique?: boolean
}

type Flow = {
  trigger: string | null
  options: { type?: string; scope?: string[]; collections?: string[] } | null
}

const props = defineProps<{ value: Options | null }>()
const emit = defineEmits<{ (e: 'input', value: Options): void }>()

const api = useApi()
const route = useRoute()
const { useCollectionsStore, useFieldsStore } = useStores()
const collectionsStore = useCollectionsStore()
const fieldsStore = useFieldsStore()

const options = computed<Options>(() => props.value ?? {})

function update(changes: Partial<Options>) {
  emit('input', { ...options.value, ...changes })
}

// The flow is not passed to operation options, so it is read from the page it is edited on
// (/settings/flows/:primaryKey/:operationId).
const flow = ref<Flow | null>(null)

onMounted(async () => {
  const flowId = route.params.primaryKey

  if (typeof flowId !== 'string' || !flowId || flowId === '+') return

  try {
    const response = await api.get(`/flows/${flowId}`, { params: { fields: ['trigger', 'options'] } })
    flow.value = response.data.data
  } catch {
    // Without the flow every collection is offered
  }
})

const flowCollections = computed(() => {
  if (flow.value?.trigger !== 'event' && flow.value?.trigger !== 'manual') return []
  return flow.value.options?.collections ?? []
})

const flowWarnings = computed(() => {
  if (!flow.value) return []

  if (flow.value.trigger === 'manual') return []

  if (flow.value.trigger !== 'event') {
    return ['This operation only works in a flow with an Event Hook or Manual trigger.']
  }

  const warnings: string[] = []
  const scope = flow.value.options?.scope ?? []

  if (flow.value.options?.type !== 'filter') {
    warnings.push('Set the trigger type to "Filter (Blocking)". The slug is added to the data before it is saved, which an action trigger cannot do.')
  }

  if (!scope.includes('items.create') && !scope.includes('items.update')) {
    warnings.push('Add items.create and items.update to the trigger scope.')
  }

  return warnings
})

const collectionItems = computed(() => {
  const collections = (collectionsStore.collections as any[]).filter(
    // Folders have no table and system collections are not offered
    (collection) => collection.schema && !collection.collection.startsWith('directus_'),
  )

  const allowed = flowCollections.value.length > 0
    ? collections.filter((collection) => flowCollections.value.includes(collection.collection))
    : collections

  const items = allowed.map((collection) => ({ text: collection.name, value: collection.collection }))
  const current = options.value.source_collection

  // Keep a saved collection visible after it was taken out of the trigger, so it can be seen and changed
  if (current && !items.some((item) => item.value === current)) {
    items.push({ text: `${current} (not in the trigger)`, value: current })
  }

  return items
})

const fields = computed(() => {
  const collection = options.value.source_collection
  if (!collection) return []

  return (fieldsStore.getFieldsForCollection(collection) as any[]).map((field) => {
    const info: FieldInfo = {
      field: field.field,
      type: field.type,
      special: field.meta?.special,
      isPrimaryKey: field.schema?.is_primary_key === true,
      isForeignKey: !!field.schema?.foreign_key_table,
    }

    return { field, reason: unsupportedReason(info) }
  })
})

const supportedFields = computed(() => fields.value.filter((item) => item.reason === null).map((item) => item.field))

// A flow saved before the template option has a source field instead, shown as the template it stands for
const template = computed(() => options.value.template ?? (options.value.source_field ? `{{${options.value.source_field}}}` : null))

// The fields of this collection that the template reads, directly or through a relation ("author" for "author.name")
const usedFields = computed(() => [...new Set(templateFields(template.value).map((path) => path.split('.')[0]!))])

const templateErrors = computed(() => {
  const names = new Set(fields.value.map((item) => item.field.field))
  const errors: string[] = []

  for (const name of usedFields.value) {
    if (!names.has(name)) errors.push(`"${name}" is not a field of this collection.`)
  }

  if (options.value.destination_field && usedFields.value.includes(options.value.destination_field)) {
    errors.push('The template cannot use the destination field.')
  }

  return errors
})

const destinationItems = computed(() =>
  supportedFields.value
    .filter((field) => !usedFields.value.includes(field.field))
    .map((field) => ({ text: field.name, value: field.field })),
)

const hiddenFields = computed(() =>
  fields.value
    // Alias fields (relations lists, headers, dividers) hold no data and are left out silently
    .filter((item) => item.reason !== null && item.field.type !== 'alias')
    .map((item) => `${item.field.name}: ${item.reason}`),
)

const destination = computed(() =>
  fields.value.find((item) => item.field.field === options.value.destination_field)?.field,
)

const destinationNotUnique = computed(() => destination.value && destination.value.schema?.is_unique !== true)

function selectCollection(collection: string | null) {
  // The fields belong to the previous collection
  update({ source_collection: collection, template: null, source_field: null, destination_field: null })
}

function updateTemplate(value: string | null) {
  update({ template: value || null, source_field: null })
}
</script>

<template>
  <div class="slug-options">
    <v-notice v-for="warning in flowWarnings" :key="warning" type="warning">{{ warning }}</v-notice>

    <div class="field">
      <p class="type-label">Source collection</p>
      <v-select
        :model-value="options.source_collection ?? null"
        :items="collectionItems"
        placeholder="Select a collection"
        @update:model-value="selectCollection"
      />
      <small class="note">
        <template v-if="flowCollections.length > 0">The collections of this flow's trigger.</template>
        <template v-else>Every collection is listed until collections are set on the flow's trigger.</template>
        The operation does nothing for items of other collections, so one operation per collection can be chained in the same flow.
      </small>
    </div>

    <template v-if="options.source_collection">
      <div class="field">
        <p class="type-label">Template</p>
        <interface-system-display-template
          :value="template"
          :collection-name="options.source_collection"
          @input="updateTemplate"
        />
        <small class="note">
          The slug is generated from this text. Pick fields of the collection and of related items, or type the
          template, for example <code v-pre>{{title}} {{city.name}}</code>. A to-many field, such as
          <code v-pre>{{tags.tags_id.name}}</code>, adds the value of every related item.
        </small>
      </div>

      <v-notice v-for="error in templateErrors" :key="error" type="danger">{{ error }}</v-notice>

      <div class="field">
        <p class="type-label">Destination field</p>
        <v-select
          :model-value="options.destination_field ?? null"
          :items="destinationItems"
          :disabled="usedFields.length === 0"
          placeholder="Select a field"
          @update:model-value="update({ destination_field: $event })"
        />
        <small class="note">The generated slug is written to this field.</small>
      </div>

      <v-notice v-if="destinationNotUnique" type="info">
        The destination field has no unique constraint. Turn on "Unique" on the field to stop duplicate slugs from being saved by other means.
      </v-notice>

      <v-notice v-if="hiddenFields.length > 0" type="info" class="hidden-fields">
        <div>
          Fields that cannot be used:
          <ul>
            <li v-for="line in hiddenFields" :key="line">{{ line }}</li>
          </ul>
        </div>
      </v-notice>
    </template>

    <div class="field">
      <p class="type-label">When a template field changes</p>
      <v-checkbox
        :model-value="options.regenerate ?? false"
        label="Regenerate the slug of items that already have one"
        @update:model-value="update({ regenerate: $event })"
      />
      <small class="note">
        Off: a slug is only generated when the destination field is empty, so links to existing items keep working.
        A slug typed in by hand is always kept and only cleaned up.
        In a flow with a Manual trigger, a boolean field named "regenerate" on the confirmation dialog overrides this setting.
      </small>
    </div>

    <div class="field">
      <p class="type-label">Duplicates</p>
      <v-checkbox
        :model-value="options.unique ?? true"
        label="Add -2, -3 … when another item already has the slug"
        @update:model-value="update({ unique: $event })"
      />
    </div>
  </div>
</template>

<style scoped>
.slug-options {
  display: grid;
  gap: 24px;
}

.field {
  display: grid;
  gap: 8px;
}

.note {
  color: var(--theme--foreground-subdued);
  font-style: italic;
}

.hidden-fields ul {
  margin: 4px 0 0;
  padding-left: 20px;
}
</style>
