import { defineOperationApp } from '@directus/extensions-sdk'
import OptionsComponent from './options.vue'
import { fromStoredTemplate } from './lib/template'

export default defineOperationApp({
  id: 'slug-generator',
  name: 'Slug Generator',
  icon: 'link',
  description: 'Generate a slug from a template of fields, such as {{title}} {{city}}, and write it to another field. With an Event Hook trigger of type Filter (Blocking) on items.create and items.update, the slug is added before the item is saved. With a Manual trigger, the slugs of the selected items are generated and saved.',
  overview: ({ source_collection: collection, template, destination_field: destination, regenerate, unique }) => [
    { label: 'Collection', text: collection ?? '—' },
    {
      label: 'Slug',
      text: `${fromStoredTemplate(template) ?? '—'} → ${destination ?? '—'}`,
    },
    { label: 'On update', text: regenerate ? 'Regenerate' : 'Only when empty' },
    { label: 'Duplicates', text: unique === false ? 'Allowed' : 'Numbered' },
  ],
  // A component instead of a field list, so the dropdowns can follow the flow's trigger collections.
  // The app registers it as `operation-options-slug-generator`, but the SDK types this case as `never`.
  options: OptionsComponent as any,
})
