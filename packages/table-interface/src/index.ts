import { defineInterface } from '@directus/extensions-sdk'
import { FIELD_TYPES } from './columns'
import TableInterface from './table-interface.vue'

export default defineInterface({
  id: 'table-interface',
  name: 'Table Interface',
  icon: 'table_chart',
  description: 'Edit a JSON array of rows as a table.',
  component: TableInterface,
  types: ['json'],
  group: 'other',
  options: [
    {
      field: 'columns',
      name: 'Columns',
      type: 'json',
      meta: {
        width: 'full',
        interface: 'list',
        note: 'Leave empty to use the keys found in the data.',
        options: {
          template: '{{ label }} ({{ key }})',
          addLabel: 'Add column',
          // Same setup as a Directus field: pick a type, then an interface
          // for that type, then that interface's own options.
          fields: [
            {
              field: 'key',
              name: 'Key',
              type: 'string',
              meta: { width: 'half', interface: 'input', required: true, options: { placeholder: 'start_date', dbSafe: true, font: 'monospace' } },
            },
            {
              field: 'label',
              name: 'Label',
              type: 'string',
              meta: { width: 'half', interface: 'input', options: { placeholder: 'Start Date' } },
            },
            {
              field: 'type',
              name: 'Type',
              type: 'string',
              schema: { default_value: 'string' },
              meta: { width: 'half', interface: 'select-dropdown', required: true, options: { choices: FIELD_TYPES } },
            },
            {
              field: 'interface',
              name: 'Interface',
              type: 'string',
              meta: { width: 'half', interface: 'system-interface', options: { typeField: 'type' } },
            },
            {
              field: 'options',
              name: 'Interface Options',
              type: 'json',
              meta: { width: 'full', interface: 'system-interface-options', options: { interfaceField: 'interface' } },
            },
            {
              field: 'choices',
              name: 'Choices (old)',
              type: 'csv',
              meta: {
                width: 'full',
                interface: 'tags',
                note: 'Used by old Select columns. Switch the type to String and the interface to Dropdown to set choices there instead.',
                hidden: true,
                conditions: [{ name: 'Old select column', rule: { type: { _eq: 'select' } }, hidden: false }],
              },
            },
            {
              field: 'width',
              name: 'Column Width',
              type: 'integer',
              meta: { width: 'half', interface: 'input', note: 'In pixels. Default: 180.', options: { min: 60, placeholder: '180' } },
            },
          ],
        },
      },
    },
    {
      field: 'addLabel',
      name: 'Add Row Label',
      type: 'string',
      meta: { width: 'half', interface: 'input', options: { placeholder: 'Add row' } },
    },
    {
      field: 'showRaw',
      name: 'Raw JSON Toggle',
      type: 'boolean',
      schema: { default_value: true },
      meta: { width: 'half', interface: 'boolean', options: { label: 'Allow editing the raw JSON' } },
    },
  ],
})
