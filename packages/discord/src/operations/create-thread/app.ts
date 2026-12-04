import { defineOperationApp } from '@directus/extensions-sdk'
import { AUTO_ARCHIVE_CHOICES, CREATE_THREAD_ID, DEFAULT_AUTO_ARCHIVE } from '../../constants'
import { allowedMentionsField, botFields, contentField, idField, reasonField, slowmodeField } from '../../lib/fields'

export default defineOperationApp({
  id: CREATE_THREAD_ID,
  name: 'Discord: Create Thread',
  icon: 'forum',
  description: 'Create a thread in a Discord channel, or a post in a forum channel.',

  overview: ({ bot, channel_id, name, type }) => [
    { label: 'Bot', text: bot || '(default)' },
    { label: 'Channel', text: channel_id || '-' },
    { label: 'Name', text: name || '-' },
    { label: 'Type', text: type === 'private' ? 'Private' : 'Public' },
  ],

  options: (options) => {
    const isPrivate = options?.type === 'private'

    return [
      ...botFields('Creating a thread'),
      idField(
        'channel_id',
        'Channel ID',
        'The parent channel: text, announcement or forum. The bot needs Create Public / Private Threads and Send Messages in Threads.',
        true,
      ),
      {
        field: 'name',
        name: 'Name',
        type: 'string' as const,
        meta: {
          width: 'half' as const,
          interface: 'input',
          required: true,
          note: 'Up to 100 characters. For forums, this is the post title.',
          options: { placeholder: 'Order #{{ $trigger.payload.id }}' },
        },
      },
      {
        field: 'type',
        name: 'Type',
        type: 'string' as const,
        schema: { default_value: 'public' },
        meta: {
          width: 'half' as const,
          interface: 'select-dropdown',
          note: 'Private threads only work in text channels and without a starting message.',
          options: {
            choices: [
              { text: 'Public', value: 'public' },
              { text: 'Private', value: 'private' },
            ],
          },
        },
      },
      ...(isPrivate
        ? [
            {
              field: 'invitable',
              name: 'Members Can Invite',
              type: 'boolean' as const,
              schema: { default_value: true },
              meta: {
                width: 'half' as const,
                interface: 'boolean',
                note: 'Let members who are not moderators add others to the thread.',
              },
            },
          ]
        : [idField('message_id', 'Start From Message ID', 'Optional. Attaches the thread to this message in the channel. Not for forums.')]),
      contentField('First message posted in the thread. Required for forum channels, optional otherwise.'),
      allowedMentionsField(),
      {
        field: 'applied_tags',
        name: 'Forum Tag IDs',
        type: 'string' as const,
        meta: {
          width: 'half' as const,
          interface: 'input',
          note: 'Forum only. Comma separated tag IDs, up to 5.',
        },
      },
      {
        field: 'auto_archive',
        name: 'Auto Archive',
        type: 'integer' as const,
        schema: { default_value: DEFAULT_AUTO_ARCHIVE },
        meta: {
          width: 'half' as const,
          interface: 'select-dropdown',
          note: 'Hide the thread after this much inactivity.',
          options: { choices: AUTO_ARCHIVE_CHOICES },
        },
      },
      slowmodeField(),
      reasonField(),
    ]
  },
})
