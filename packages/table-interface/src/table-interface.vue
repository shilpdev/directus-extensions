<template>
  <div class="table-interface">
    <div v-if="showRaw" class="toolbar">
      <v-button x-small secondary :disabled="rawMode && !!rawError" @click="toggleRaw">
        <v-icon :name="rawMode ? 'table_chart' : 'code'" left x-small />
        {{ rawMode ? 'Table' : 'Raw JSON' }}
      </v-button>
    </div>

    <template v-if="rawMode">
      <interface-input-code
        :value="rawText"
        :disabled="disabled"
        language="JSON"
        line-number
        @input="onRawInput($event ?? '')"
      />
      <v-notice v-if="rawError" type="danger" class="notice">{{ rawError }}</v-notice>
    </template>

    <template v-else>
      <v-notice v-if="duplicateKeys.length > 0" type="warning" class="notice">
        Columns with the same key are shown once: {{ duplicateKeys.join(', ') }}. Give each column its own key.
      </v-notice>

      <v-notice v-if="invalidValue" type="warning" class="notice">
        The stored value is not an array of objects. Fix it in the raw JSON view.
      </v-notice>

      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th v-for="column in columns" :key="column.key" :style="cellStyle(column)">{{ column.label || column.key }}</th>
              <th class="actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-if="rows.length === 0">
              <td :colspan="columns.length + 1" class="empty">No rows</td>
            </tr>
            <tr v-for="(row, index) in rows" :key="rowIds[index]">
              <td v-for="column in columns" :key="column.key" :style="cellStyle(column)">
                <component
                  :is="`interface-${column.interface}`"
                  v-bind="column.options"
                  :value="row[column.key] ?? null"
                  :type="column.type"
                  :field="column.key"
                  :collection="collection"
                  :primary-key="primaryKey"
                  :disabled="disabled"
                  width="full"
                  @input="setCell(index, column.key, $event)"
                />
              </td>
              <td class="actions">
                <v-icon v-tooltip="'Move up'" name="arrow_upward" small clickable :disabled="disabled || index === 0" @click="moveRow(index, -1)" />
                <v-icon v-tooltip="'Move down'" name="arrow_downward" small clickable :disabled="disabled || index === rows.length - 1" @click="moveRow(index, 1)" />
                <v-icon v-tooltip="'Remove row'" name="close" small clickable :disabled="disabled" @click="removeRow(index)" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <v-notice v-if="!invalidValue && columns.length === 0" type="info" class="notice">
        No columns yet. Add columns in the field's interface options, or add rows in the raw JSON view.
      </v-notice>

      <v-button v-if="!invalidValue" small secondary :disabled="disabled || columns.length === 0" class="add" @click="addRow">
        {{ addLabel || 'Add row' }}
      </v-button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { DEFAULT_COLUMN_WIDTH, emptyValue, inferColumn, normalizeColumn, type Column, type Row } from './columns'

const props = withDefaults(
  defineProps<{
    value: unknown
    disabled?: boolean
    collection?: string
    primaryKey?: string | number
    columns?: Record<string, unknown>[] | null
    addLabel?: string | null
    showRaw?: boolean
  }>(),
  { disabled: false, columns: null, addLabel: null, showRaw: true },
)

const emit = defineEmits<{ input: [value: Row[] | null] }>()

const rawMode = ref(false)
const rawText = ref('')
const rawError = ref<string | null>(null)

const invalidValue = computed(() => props.value != null && !isRowArray(props.value))

const rows = computed<Row[]>(() => (isRowArray(props.value) ? props.value : []))

const configuredColumns = computed<Column[]>(() => (props.columns ?? []).flatMap((raw) => (raw ? normalizeColumn(raw) ?? [] : [])))

const duplicateKeys = computed(() => {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const column of configuredColumns.value) (seen.has(column.key) ? duplicates : seen).add(column.key)
  return [...duplicates]
})

// Configured columns win (first one per key); otherwise every key found in
// the rows, in order of first appearance.
const columns = computed<Column[]>(() => {
  if (configuredColumns.value.length > 0) {
    const seen = new Set<string>()
    return configuredColumns.value.filter((column) => !seen.has(column.key) && !!seen.add(column.key))
  }

  const keys = new Set<string>()
  for (const row of rows.value) Object.keys(row).forEach((key) => keys.add(key))
  return [...keys].map((key) => inferColumn(rows.value, key))
})

// Stable ids for the rows, so Vue keeps each row's cell components with
// that row when rows are added, removed or moved. They live only in the
// UI and are never saved.
let nextRowId = 0
const rowIds = ref<number[]>([])

watch(
  () => rows.value.length,
  (length) => {
    if (rowIds.value.length === length) return
    rowIds.value = Array.from({ length }, () => nextRowId++)
  },
  { immediate: true },
)

function cellStyle(column: Column) {
  const width = `${column.width ?? DEFAULT_COLUMN_WIDTH}px`
  return { minWidth: width, width }
}

function isRowArray(value: unknown): value is Row[] {
  return Array.isArray(value) && value.every((row) => row !== null && typeof row === 'object' && !Array.isArray(row))
}

function update(next: Row[]) {
  emit('input', next.length > 0 ? next : null)
}

function setCell(index: number, key: string, value: unknown) {
  update(rows.value.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)))
}

function addRow() {
  const empty: Row = {}
  for (const column of columns.value) empty[column.key] = emptyValue(column)
  rowIds.value = [...rowIds.value, nextRowId++]
  update([...rows.value, empty])
}

function removeRow(index: number) {
  rowIds.value = rowIds.value.filter((_, rowIndex) => rowIndex !== index)
  update(rows.value.filter((_, rowIndex) => rowIndex !== index))
}

function moveRow(index: number, offset: number) {
  update(move(rows.value, index, offset))
  rowIds.value = move(rowIds.value, index, offset)
}

function move<T>(list: T[], index: number, offset: number) {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(index + offset, 0, item)
  return next
}

function toggleRaw() {
  if (!rawMode.value) loadRawText()
  rawMode.value = !rawMode.value
}

function loadRawText() {
  rawText.value = props.value == null ? '[]' : JSON.stringify(props.value, null, 2)
  rawError.value = null
}

// The raw text is the source while typing. When the value changes from
// outside (Discard Changes, a save, a revision), reload the text so stale
// text is never saved back.
watch(
  () => props.value,
  (value) => {
    if (!rawMode.value || rawError.value) return
    if (JSON.stringify(value ?? null) !== JSON.stringify(parseRaw(rawText.value))) loadRawText()
  },
  { deep: true },
)

function parseRaw(text: string) {
  if (text.trim() === '') return null
  try {
    const parsed = JSON.parse(text)
    return Array.isArray(parsed) && parsed.length === 0 ? null : parsed
  } catch {
    return undefined
  }
}

function onRawInput(text: string) {
  rawText.value = text
  if (text.trim() === '') {
    rawError.value = null
    emit('input', null)
    return
  }

  try {
    const parsed = JSON.parse(text)
    if (!isRowArray(parsed)) {
      rawError.value = 'The value must be an array of objects, e.g. [{ "name": "A" }].'
      return
    }
    rawError.value = null
    emit('input', parsed.length > 0 ? parsed : null)
  } catch (err) {
    rawError.value = `Invalid JSON: ${(err as Error).message}`
  }
}
</script>

<style scoped>
.toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.table-wrap {
  overflow-x: auto;
  border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
  border-radius: var(--theme--border-radius);
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 6px 8px;
  text-align: left;
  vertical-align: middle;
  border-bottom: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

th {
  color: var(--theme--foreground-subdued);
  font-weight: 600;
  white-space: nowrap;
  background: var(--theme--background-subdued);
}

tbody tr:last-child td {
  border-bottom: none;
}

.actions {
  min-width: 0;
  width: 1%;
  white-space: nowrap;
}

.actions .v-icon + .v-icon {
  margin-left: 4px;
}

.empty {
  color: var(--theme--foreground-subdued);
  text-align: center;
}

.notice,
.add {
  margin-top: 8px;
}
</style>
