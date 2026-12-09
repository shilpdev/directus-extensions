import { defineOperationApi } from '@directus/extensions-sdk'
import { AUTO_ARCHIVE_CHOICES, CHANNEL_TYPES, CREATE_THREAD_ID, MAX_SLOWMODE_SECONDS } from '../../constants'
import { discordRequest, getChannel, toAppUrl, type DiscordChannel, type DiscordMessage } from '../../lib/discord'
import { assertGuildAllowed, getBotToken } from '../../lib/env'
import { invalidOption } from '../../lib/errors'
import { buildMessage, hasMessage, type MessageOptions } from '../../lib/message'
import { requireId, requireText, toBoolean, toId, toIdList, toInteger, toText } from '../../lib/options'

interface Options extends MessageOptions {
  bot?: string
  channel_id?: string
  name?: string
  type?: string
  invitable?: boolean
  message_id?: string
  applied_tags?: string
  auto_archive?: number | string
  slowmode?: number | string
  reason?: string
}

interface ForumThread extends DiscordChannel {
  message?: DiscordMessage
}

const AUTO_ARCHIVE_MINUTES = AUTO_ARCHIVE_CHOICES.map((choice) => choice.value)

function toAutoArchive(value: unknown): number | undefined {
  const minutes = toInteger(value, 'Auto Archive', 60, 10080)
  if (minutes !== undefined && !AUTO_ARCHIVE_MINUTES.includes(minutes)) {
    throw invalidOption(`Auto Archive must be one of ${AUTO_ARCHIVE_MINUTES.join(', ')} minutes.`)
  }
  return minutes
}

// Threads in announcement channels have their own type and are always public.
function toThreadType(isAnnouncement: boolean, isPrivate: boolean): number {
  if (isAnnouncement) return CHANNEL_TYPES.announcementThread
  if (isPrivate) return CHANNEL_TYPES.privateThread
  return CHANNEL_TYPES.publicThread
}

export default defineOperationApi<Options>({
  id: CREATE_THREAD_ID,

  handler: async (options, { env }) => {
    const bot = getBotToken(env, options.bot)
    const channelId = requireId(options.channel_id, 'Channel ID')
    const name = requireText(options.name, 'Name')
    if (name.length > 100) throw invalidOption('Name can be up to 100 characters.')

    const isPrivate = toText(options.type) === 'private'
    const startMessageId = isPrivate ? undefined : toId(options.message_id, 'Start From Message ID')
    const reason = toText(options.reason)
    const common = {
      name,
      auto_archive_duration: toAutoArchive(options.auto_archive),
      rate_limit_per_user: toInteger(options.slowmode, 'Slowmode', 0, MAX_SLOWMODE_SECONDS),
    }

    // Each kind of parent channel creates threads through a different endpoint.
    const parent = await getChannel(channelId, bot.secret)
    assertGuildAllowed(env, parent.guild_id)

    const isForum = parent.type === CHANNEL_TYPES.forum || parent.type === CHANNEL_TYPES.media
    const isAnnouncement = parent.type === CHANNEL_TYPES.announcement
    if (!isForum && !isAnnouncement && parent.type !== CHANNEL_TYPES.text) {
      throw invalidOption(`Channel ${channelId} can't have threads. Use a text, announcement or forum channel.`)
    }

    let thread: ForumThread
    let messageId: string | null = null

    if (isForum) {
      // A forum post is a thread whose first message is required and sent along with it.
      if (!hasMessage(options)) throw invalidOption('Content is required to create a forum post.')
      if (isPrivate) throw invalidOption('Forum posts are always public.')
      thread = await discordRequest<ForumThread>({
        method: 'POST',
        url: `/channels/${channelId}/threads`,
        botToken: bot.secret,
        reason,
        body: { ...common, applied_tags: toIdList(options.applied_tags, 'Forum Tag IDs'), message: buildMessage(options) },
      })
      // The starter message of a forum post has the same ID as the post.
      messageId = thread.message?.id ?? thread.id
    } else {
      if (isPrivate && isAnnouncement) throw invalidOption('Announcement channels only have public threads.')

      // Building the message first means a bad option fails before the thread exists.
      const firstMessage = hasMessage(options) ? buildMessage(options) : undefined

      thread = startMessageId
        ? await discordRequest<ForumThread>({
            method: 'POST',
            url: `/channels/${channelId}/messages/${startMessageId}/threads`,
            botToken: bot.secret,
            reason,
            body: common,
          })
        : await discordRequest<ForumThread>({
            method: 'POST',
            url: `/channels/${channelId}/threads`,
            botToken: bot.secret,
            reason,
            body: {
              ...common,
              type: toThreadType(isAnnouncement, isPrivate),
              invitable: isPrivate ? toBoolean(options.invitable ?? true) : undefined,
            },
          })

      if (firstMessage) {
        const sent = await discordRequest<DiscordMessage>({
          method: 'POST',
          url: `/channels/${thread.id}/messages`,
          botToken: bot.secret,
          body: firstMessage,
        })
        messageId = sent.id
      }
    }

    return {
      id: thread.id,
      name: thread.name,
      type: isPrivate ? 'private' : 'public',
      parent_id: channelId,
      guild_id: parent.guild_id ?? null,
      message_id: messageId,
      url: toAppUrl(parent.guild_id, thread.id),
      bot: bot.name,
    }
  },
})
