import { defineOperationApi } from '@directus/extensions-sdk'
import { SEND_MESSAGE_ID } from '../../constants'
import { discordRequest, getChannel, toAppUrl, type DiscordMessage } from '../../lib/discord'
import { assertGuildAllowed, getBotToken, getWebhookUrl } from '../../lib/env'
import { invalidOption } from '../../lib/errors'
import { buildMessage, type MessageOptions } from '../../lib/message'
import { requireId, toId, toText } from '../../lib/options'

interface Options extends MessageOptions {
  send_via?: string
  bot?: string
  channel_id?: string
  reply_to?: string
  webhook?: string
  thread_id?: string
  thread_name?: string
  username?: string
  avatar_url?: string
}

interface SendResult {
  id: string
  channel_id: string
  guild_id: string | null
  url: string | null
  sent_via: 'bot' | 'webhook'
  sender: string
}

async function sendWithBot(options: Options, env: Record<string, unknown>): Promise<SendResult> {
  const bot = getBotToken(env, options.bot)
  const channelId = requireId(options.channel_id, 'Channel ID')
  const replyTo = toId(options.reply_to, 'Reply To Message ID')
  const message = buildMessage(options)

  // The channel is read first to know its server, for the allow list and the message link.
  const channel = await getChannel(channelId, bot.secret)
  assertGuildAllowed(env, channel.guild_id)

  const sent = await discordRequest<DiscordMessage>({
    method: 'POST',
    url: `/channels/${channelId}/messages`,
    botToken: bot.secret,
    body: {
      ...message,
      message_reference: replyTo ? { message_id: replyTo } : undefined,
    },
  })

  const guildId = channel.guild_id ?? null
  return {
    id: sent.id,
    channel_id: sent.channel_id,
    guild_id: guildId,
    url: toAppUrl(channel.guild_id, sent.channel_id, sent.id),
    sent_via: 'bot',
    sender: bot.name,
  }
}

async function sendWithWebhook(options: Options, env: Record<string, unknown>): Promise<SendResult> {
  const webhook = getWebhookUrl(env, options.webhook)
  const threadId = toId(options.thread_id, 'Thread ID')
  const threadName = toText(options.thread_name)
  const message = buildMessage(options)

  if (threadId && threadName) {
    throw invalidOption('Use either Thread ID (post in a thread) or Forum Post Title (start a forum post), not both.')
  }

  // wait=true makes Discord return the created message instead of an empty 204.
  const sent = await discordRequest<DiscordMessage>({
    method: 'POST',
    url: webhook.url,
    query: { wait: 'true', thread_id: threadId },
    body: {
      ...message,
      username: toText(options.username),
      avatar_url: toText(options.avatar_url),
      thread_name: threadName,
    },
  })

  // Webhook messages don't carry their server, so it is read from the webhook for the link.
  const info = await discordRequest<{ guild_id?: string }>({ method: 'GET', url: webhook.url }).catch(() => undefined)
  const guildId = sent.guild_id ?? info?.guild_id

  return {
    id: sent.id,
    channel_id: sent.channel_id,
    guild_id: guildId ?? null,
    url: guildId ? toAppUrl(guildId, sent.channel_id, sent.id) : null,
    sent_via: 'webhook',
    sender: webhook.name,
  }
}

export default defineOperationApi<Options>({
  id: SEND_MESSAGE_ID,

  handler: async (options, { env }) => {
    const sendVia = toText(options.send_via) ?? 'bot'
    if (sendVia === 'bot') return sendWithBot(options, env)
    if (sendVia === 'webhook') return sendWithWebhook(options, env)
    throw invalidOption(`Unknown Send Via "${sendVia}". Use "bot" or "webhook".`)
  },
})
