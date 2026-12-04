import { ALLOWED_MENTION_CHOICES, BOT_TOKEN_ENV_PREFIX, MAX_SLOWMODE_SECONDS, WEBHOOK_ENV_PREFIX } from '../constants'

/*
 * Option fields shared by the operations' forms. Notices tell the user which
 * env variable a choice needs, since the form can't read the environment.
 */

export function botFields(purpose: string) {
  return [
    {
      field: 'bot_notice',
      type: 'alias' as const,
      meta: {
        width: 'full' as const,
        interface: 'presentation-notice',
        options: {
          color: 'warning',
          icon: 'smart_toy',
          text: `${purpose} needs a Discord bot. Its token is read from <code>${BOT_TOKEN_ENV_PREFIX}&lt;NAME&gt;</code>, e.g. bot <code>main</code> uses <code>${BOT_TOKEN_ENV_PREFIX}MAIN</code>. Add the bot to the server and give it the permissions this action needs. Never paste the token in this form.`,
        },
      },
    },
    {
      field: 'bot',
      name: 'Bot',
      type: 'string' as const,
      meta: {
        width: 'half' as const,
        interface: 'input',
        note: `Name of the bot, the <code>&lt;NAME&gt;</code> part of <code>${BOT_TOKEN_ENV_PREFIX}&lt;NAME&gt;</code>. Empty works when only one bot is set.`,
        options: { placeholder: 'main' },
      },
    },
  ]
}

export function webhookFields() {
  return [
    {
      field: 'webhook_notice',
      type: 'alias' as const,
      meta: {
        width: 'full' as const,
        interface: 'presentation-notice',
        options: {
          color: 'warning',
          icon: 'webhook',
          text: `Sending with a webhook needs a webhook URL in <code>${WEBHOOK_ENV_PREFIX}&lt;NAME&gt;</code>, e.g. webhook <code>alerts</code> uses <code>${WEBHOOK_ENV_PREFIX}ALERTS</code>. Create it in Discord under Channel Settings &gt; Integrations &gt; Webhooks. A webhook only posts to its own channel and the threads in it.`,
        },
      },
    },
    {
      field: 'webhook',
      name: 'Webhook',
      type: 'string' as const,
      meta: {
        width: 'half' as const,
        interface: 'input',
        note: `Name of the webhook, the <code>&lt;NAME&gt;</code> part of <code>${WEBHOOK_ENV_PREFIX}&lt;NAME&gt;</code>. Empty works when only one webhook is set.`,
        options: { placeholder: 'alerts' },
      },
    },
  ]
}

export function idField(field: string, name: string, note: string, required = false, width: 'half' | 'full' = 'half') {
  return {
    field,
    name,
    type: 'string' as const,
    meta: {
      width,
      interface: 'input',
      required,
      note,
      options: { placeholder: '1234567890123456789', trim: true },
    },
  }
}

export function contentField(note: string, required = false) {
  return {
    field: 'content',
    name: 'Content',
    type: 'text' as const,
    meta: {
      width: 'full' as const,
      interface: 'input-multiline',
      required,
      note,
      options: { placeholder: 'New order #{{ $trigger.payload.id }} from {{ $trigger.payload.customer }}' },
    },
  }
}

export function allowedMentionsField() {
  return {
    field: 'allowed_mentions',
    name: 'Allowed Mentions',
    type: 'string' as const,
    schema: { default_value: 'none' },
    meta: {
      width: 'half' as const,
      interface: 'select-dropdown',
      note: 'Who the message may ping. "None" keeps text from flow data from pinging anyone.',
      options: { choices: ALLOWED_MENTION_CHOICES },
    },
  }
}

export function slowmodeField() {
  return {
    field: 'slowmode',
    name: 'Slowmode',
    type: 'integer' as const,
    meta: {
      width: 'half' as const,
      interface: 'input',
      note: `Seconds a member waits between messages, 0 to ${MAX_SLOWMODE_SECONDS}. Empty = off.`,
      options: { min: 0, max: MAX_SLOWMODE_SECONDS, placeholder: '0' },
    },
  }
}

export function reasonField() {
  return {
    field: 'reason',
    name: 'Reason',
    type: 'string' as const,
    meta: {
      width: 'full' as const,
      interface: 'input',
      note: "Optional. Shown in the server's audit log.",
      options: { placeholder: 'Created by Directus flow' },
    },
  }
}
