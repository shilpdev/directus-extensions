import { defineOperationApp } from '@directus/extensions-sdk'
import { CHANNEL_TYPE_CHOICES, CREATE_CHANNEL_ID, SLOWMODE_CHANNEL_TYPES, TOPIC_CHANNEL_TYPES } from '../../constants'
import { botFields, idField, reasonField, slowmodeField } from '../../lib/fields'

const PERMISSIONS_PLACEHOLDER = `[
  { "id": "<server ID = @everyone role>", "type": 0, "deny": "1024" },
  { "id": "<role ID>", "type": 0, "allow": "1024" }
]`

export default defineOperationApp({
  id: CREATE_CHANNEL_ID,
  name: 'Discord: Create Channel',
  icon: 'add_comment',
  description: 'Create a channel or category in a Discord server.',

  overview: ({ bot, guild_id, name, type }) => [
    { label: 'Bot', text: bot || '(default)' },
    { label: 'Server', text: guild_id || '-' },
    { label: 'Name', text: name || '-' },
    { label: 'Type', text: CHANNEL_TYPE_CHOICES.find((choice) => choice.value === type)?.text ?? 'Text' },
  ],

  options: (options) => {
    const type = options?.type ?? 'text'
    const isCategory = type === 'category'

    return [
      ...botFields('Creating a channel'),
      idField('guild_id', 'Server ID', 'The server to create the channel in. The bot needs Manage Channels there.', true),
      {
        field: 'name',
        name: 'Name',
        type: 'string' as const,
        meta: {
          width: 'half' as const,
          interface: 'input',
          required: true,
          note: 'Up to 100 characters. Discord lowercases text channel names and turns spaces into dashes.',
          options: { placeholder: 'order-{{ $trigger.payload.id }}' },
        },
      },
      {
        field: 'type',
        name: 'Type',
        type: 'string' as const,
        schema: { default_value: 'text' },
        meta: {
          width: 'half' as const,
          interface: 'select-dropdown',
          options: { choices: CHANNEL_TYPE_CHOICES },
        },
      },
      ...(isCategory
        ? []
        : [idField('parent_id', 'Category ID', 'Optional. The category to put the channel in.')]),
      ...(TOPIC_CHANNEL_TYPES.includes(type)
        ? [
            {
              field: 'topic',
              name: 'Topic',
              type: 'text' as const,
              meta: {
                width: 'full' as const,
                interface: 'input-multiline',
                note: 'Optional. Up to 1024 characters (4096 for forums).',
              },
            },
          ]
        : []),
      ...(SLOWMODE_CHANNEL_TYPES.includes(type) ? [slowmodeField()] : []),
      ...(isCategory
        ? []
        : [
            {
              field: 'nsfw',
              name: 'Age-Restricted (NSFW)',
              type: 'boolean' as const,
              schema: { default_value: false },
              meta: { width: 'half' as const, interface: 'boolean' },
            },
          ]),
      {
        field: 'permission_overwrites',
        name: 'Permission Overwrites',
        type: 'json' as const,
        meta: {
          width: 'full' as const,
          interface: 'input-code',
          note: 'Optional, advanced. A JSON array of <a href="https://discord.com/developers/docs/resources/channel#overwrite-object" target="_blank">overwrite objects</a>. Type 0 = role, 1 = member. The example makes the channel visible to one role only (1024 = View Channel).',
          options: { language: 'json', placeholder: PERMISSIONS_PLACEHOLDER },
        },
      },
      reasonField(),
    ]
  },
})
