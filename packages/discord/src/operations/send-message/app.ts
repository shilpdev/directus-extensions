import { defineOperationApp } from '@directus/extensions-sdk'
import { SEND_MESSAGE_ID, SEND_VIA } from '../../constants'
import { allowedMentionsField, botFields, contentField, idField, webhookFields } from '../../lib/fields'

const EMBEDS_PLACEHOLDER = `[
  {
    "title": "{{ $trigger.payload.title }}",
    "description": "{{ $trigger.payload.summary }}",
    "color": 5793266
  }
]`

export default defineOperationApp({
  id: SEND_MESSAGE_ID,
  name: 'Discord: Send Message',
  icon: 'send',
  description: 'Send a message to a Discord channel or thread, with a bot or a webhook.',

  overview: ({ send_via, bot, webhook, channel_id, thread_id }) => {
    if (send_via === 'webhook') {
      return [
        { label: 'Via', text: `Webhook ${webhook || '(default)'}` },
        { label: 'Thread', text: thread_id || '-' },
      ]
    }
    return [
      { label: 'Via', text: `Bot ${bot || '(default)'}` },
      { label: 'Channel', text: channel_id || '-' },
    ]
  },

  options: (options) => {
    const isWebhook = options?.send_via === 'webhook'

    const botOptions = [
      ...botFields('Sending with a bot'),
      idField('channel_id', 'Channel ID', 'A channel or a thread. The bot needs View Channel and Send Messages (in Threads).', true),
      idField('reply_to', 'Reply To Message ID', 'Optional. Sends the message as a reply to this message in the same channel.', false, 'full'),
    ]

    const webhookOptions = [
      ...webhookFields(),
      idField('thread_id', 'Thread ID', "Optional. A thread in the webhook's channel. Empty = the channel itself."),
      {
        field: 'thread_name',
        name: 'Forum Post Title',
        type: 'string' as const,
        meta: {
          width: 'full' as const,
          interface: 'input',
          note: 'Forum channels only. Creates a new post with this title and the message as its first message.',
        },
      },
      {
        field: 'username',
        name: 'Username',
        type: 'string' as const,
        meta: {
          width: 'half' as const,
          interface: 'input',
          note: "Optional. Overrides the webhook's name for this message.",
        },
      },
      {
        field: 'avatar_url',
        name: 'Avatar URL',
        type: 'string' as const,
        meta: {
          width: 'half' as const,
          interface: 'input',
          note: "Optional. Overrides the webhook's avatar for this message.",
        },
      },
    ]

    return [
      {
        field: 'send_via',
        name: 'Send Via',
        type: 'string' as const,
        schema: { default_value: 'bot' },
        meta: {
          width: 'full' as const,
          interface: 'select-radio',
          required: true,
          options: { choices: SEND_VIA },
        },
      },
      ...(isWebhook ? webhookOptions : botOptions),
      contentField('Up to 2000 characters, Markdown supported. Content or Embeds is required.'),
      {
        field: 'embeds',
        name: 'Embeds',
        type: 'json' as const,
        meta: {
          width: 'full' as const,
          interface: 'input-code',
          note: 'Optional. A JSON array of up to 10 <a href="https://discord.com/developers/docs/resources/message#embed-object" target="_blank">Discord embed objects</a>.',
          options: { language: 'json', placeholder: EMBEDS_PLACEHOLDER, template: EMBEDS_PLACEHOLDER },
        },
      },
      allowedMentionsField(),
      {
        field: 'silent',
        name: 'Silent',
        type: 'boolean' as const,
        schema: { default_value: false },
        meta: {
          width: 'half' as const,
          interface: 'boolean',
          note: 'Send without push notifications.',
        },
      },
      {
        field: 'suppress_embeds',
        name: 'Suppress Embeds',
        type: 'boolean' as const,
        schema: { default_value: false },
        meta: {
          width: 'half' as const,
          interface: 'boolean',
          note: 'Hide link previews.',
        },
      },
    ]
  },
})
