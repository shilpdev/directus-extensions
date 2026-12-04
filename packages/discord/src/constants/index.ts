export const SEND_MESSAGE_ID = 'shilp-discord-send-message'
export const CREATE_CHANNEL_ID = 'shilp-discord-create-channel'
export const CREATE_THREAD_ID = 'shilp-discord-create-thread'

/*
 * Each bot and webhook is an env variable named after it, so flows only carry
 * the name and never the secret.
 * Example: SHILP_DISCORD_BOT_TOKEN_MAIN=... is the bot "main".
 */
export const BOT_TOKEN_ENV_PREFIX = 'SHILP_DISCORD_BOT_TOKEN_'
export const WEBHOOK_ENV_PREFIX = 'SHILP_DISCORD_WEBHOOK_'
export const ALLOWED_GUILDS_ENV = 'SHILP_DISCORD_ALLOWED_GUILDS'

export const API_BASE_URL = 'https://discord.com/api/v10'
export const APP_BASE_URL = 'https://discord.com/channels'

// Discord rejects requests without a User-Agent in this format.
export const USER_AGENT = 'DiscordBot (https://github.com/shilpdev/directus-extensions, 0.1.0)'

export const REQUEST_TIMEOUT_MS = 15_000

/*
 * On a 429 the operation waits for Discord's retry_after and tries once more,
 * but only when the wait is short. Flows run inside Directus, so a long sleep
 * would hold the flow for no clear benefit.
 */
export const MAX_RATE_LIMIT_WAIT_MS = 10_000

export const MAX_CONTENT_LENGTH = 2000
export const MAX_EMBEDS = 10
export const MAX_SLOWMODE_SECONDS = 21600

// https://discord.com/developers/docs/resources/message#message-object-message-flags
export const MESSAGE_FLAGS = {
  suppressEmbeds: 1 << 2,
  suppressNotifications: 1 << 12,
}

// https://discord.com/developers/docs/resources/channel#channel-object-channel-types
export const CHANNEL_TYPES = {
  text: 0,
  voice: 2,
  category: 4,
  announcement: 5,
  announcementThread: 10,
  publicThread: 11,
  privateThread: 12,
  stage: 13,
  forum: 15,
  media: 16,
}

export const SEND_VIA = [
  { text: 'Bot', value: 'bot' },
  { text: 'Webhook', value: 'webhook' },
]

/*
 * Who a message may ping. "none" is the default so text that comes from flow
 * data can never ping @everyone by accident.
 */
export const ALLOWED_MENTIONS: Record<string, string[]> = {
  none: [],
  users: ['users'],
  users_roles: ['users', 'roles'],
  everyone: ['users', 'roles', 'everyone'],
}

export const ALLOWED_MENTION_CHOICES = [
  { text: 'None', value: 'none' },
  { text: 'Users', value: 'users' },
  { text: 'Users & Roles', value: 'users_roles' },
  { text: 'Everyone (incl. @everyone and @here)', value: 'everyone' },
]

// Channel types, by option value, that have a topic and that accept a slowmode.
export const TOPIC_CHANNEL_TYPES = ['text', 'announcement', 'forum']
export const SLOWMODE_CHANNEL_TYPES = ['text', 'forum', 'voice', 'stage']

export const CHANNEL_TYPE_CHOICES = [
  { text: 'Text', value: 'text' },
  { text: 'Announcement', value: 'announcement' },
  { text: 'Forum', value: 'forum' },
  { text: 'Voice', value: 'voice' },
  { text: 'Stage', value: 'stage' },
  { text: 'Category', value: 'category' },
]

// Minutes of inactivity after which Discord archives a thread.
export const AUTO_ARCHIVE_CHOICES = [
  { text: '1 hour', value: 60 },
  { text: '24 hours', value: 1440 },
  { text: '3 days', value: 4320 },
  { text: '1 week', value: 10080 },
]

export const DEFAULT_AUTO_ARCHIVE = 1440
