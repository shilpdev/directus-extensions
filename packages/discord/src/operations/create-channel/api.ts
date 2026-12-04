import { defineOperationApi } from '@directus/extensions-sdk'
import { CHANNEL_TYPES, CREATE_CHANNEL_ID, MAX_SLOWMODE_SECONDS, SLOWMODE_CHANNEL_TYPES, TOPIC_CHANNEL_TYPES } from '../../constants'
import { discordRequest, toAppUrl, type DiscordChannel } from '../../lib/discord'
import { assertGuildAllowed, getBotToken } from '../../lib/env'
import { invalidOption } from '../../lib/errors'
import { requireId, requireText, toBoolean, toId, toInteger, toObjectArray, toText } from '../../lib/options'

interface Options {
  bot?: string
  guild_id?: string
  name?: string
  type?: string
  parent_id?: string
  topic?: string
  slowmode?: number | string
  nsfw?: boolean
  permission_overwrites?: unknown
  reason?: string
}

type ChannelTypeKey = 'text' | 'announcement' | 'forum' | 'voice' | 'stage' | 'category'
const CHANNEL_TYPE_KEYS: ChannelTypeKey[] = ['text', 'announcement', 'forum', 'voice', 'stage', 'category']

function toChannelType(value: unknown): ChannelTypeKey {
  const type = toText(value) ?? 'text'
  if (!CHANNEL_TYPE_KEYS.includes(type as ChannelTypeKey)) {
    throw invalidOption(`Unknown Type "${type}". Use one of: ${CHANNEL_TYPE_KEYS.join(', ')}.`)
  }
  return type as ChannelTypeKey
}

export default defineOperationApi<Options>({
  id: CREATE_CHANNEL_ID,

  handler: async (options, { env }) => {
    const bot = getBotToken(env, options.bot)
    const guildId = requireId(options.guild_id, 'Server ID')
    assertGuildAllowed(env, guildId)

    const name = requireText(options.name, 'Name')
    if (name.length > 100) throw invalidOption('Name can be up to 100 characters.')

    const type = toChannelType(options.type)
    const isCategory = type === 'category'

    /*
     * Fields that don't apply to the type are left out rather than rejected,
     * since the form hides them but a value set earlier may still be stored.
     */
    const channel = await discordRequest<DiscordChannel>({
      method: 'POST',
      url: `/guilds/${guildId}/channels`,
      botToken: bot.secret,
      reason: toText(options.reason),
      body: {
        name,
        type: CHANNEL_TYPES[type],
        parent_id: isCategory ? undefined : toId(options.parent_id, 'Category ID'),
        topic: TOPIC_CHANNEL_TYPES.includes(type) ? toText(options.topic) : undefined,
        rate_limit_per_user: SLOWMODE_CHANNEL_TYPES.includes(type)
          ? toInteger(options.slowmode, 'Slowmode', 0, MAX_SLOWMODE_SECONDS)
          : undefined,
        nsfw: isCategory ? undefined : toBoolean(options.nsfw),
        permission_overwrites: toObjectArray(options.permission_overwrites, 'Permission Overwrites'),
      },
    })

    return {
      id: channel.id,
      name: channel.name,
      type,
      guild_id: guildId,
      parent_id: channel.parent_id ?? null,
      url: toAppUrl(guildId, channel.id),
      bot: bot.name,
    }
  },
})
