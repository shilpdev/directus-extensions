import { ALLOWED_GUILDS_ENV, BOT_TOKEN_ENV_PREFIX, WEBHOOK_ENV_PREFIX } from '../constants'
import { DiscordError, invalidOption } from './errors'
import { toText } from './options'

type Env = Record<string, unknown>

/*
 * Directus casts env values it recognises, e.g. a single guild ID becomes a
 * number and loses digits, and a comma separated value becomes an array.
 * The raw text in process.env is kept when there is one, so IDs stay exact.
 */
function readEnv(env: Env, key: string): string | undefined {
  const value = env[key]
  if (typeof value === 'string') return toText(value)
  const raw = process.env[key]
  if (typeof raw === 'string') return toText(raw.replace(/^string:/, ''))
  if (Array.isArray(value)) return value.join(',')
  return toText(value)
}

/*
 * Bot and webhook names are matched case-insensitively and with any
 * separator, so a flow can say "client-a" for SHILP_DISCORD_BOT_TOKEN_CLIENT_A.
 */
function toEnvName(name: string): string {
  return name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')
}

// Names of all configured entries, e.g. ["MAIN", "CLIENT_A"]
function listNames(env: Env, prefix: string): string[] {
  const keys = new Set([...Object.keys(env), ...Object.keys(process.env)])
  const names = [...keys]
    // Directus reads *_FILE variables into the key without the suffix.
    .filter((key) => key.startsWith(prefix) && !key.endsWith('_FILE'))
    .filter((key) => readEnv(env, key) !== undefined)
    .map((key) => key.slice(prefix.length))
    .filter((name) => name !== '')
  return names.sort()
}

/*
 * The secret for a bot or webhook name. A blank name works when exactly one
 * is configured, which covers the common single bot / single webhook setup.
 */
function resolveSecret(env: Env, prefix: string, kind: string, name: unknown): { name: string; secret: string } {
  const names = listNames(env, prefix)
  const requested = toText(name)

  if (!requested) {
    if (names.length === 0) {
      throw new DiscordError('NOT_CONFIGURED', `No ${kind} is configured. Set ${prefix}<NAME> in the Directus environment and restart Directus.`)
    }
    if (names.length > 1) {
      throw invalidOption(`More than one ${kind} is configured, so pick one by name: ${names.join(', ')}.`)
    }
    const only = names[0]!
    return { name: only, secret: readEnv(env, prefix + only)! }
  }

  const envName = toEnvName(requested)
  const secret = readEnv(env, prefix + envName)
  if (!secret) {
    const available = names.length > 0 ? ` Configured: ${names.join(', ')}.` : ''
    throw new DiscordError('NOT_CONFIGURED', `${kind} "${requested}" is not configured. Set ${prefix}${envName} in the Directus environment.${available}`)
  }
  return { name: envName, secret }
}

export function getBotToken(env: Env, name: unknown) {
  return resolveSecret(env, BOT_TOKEN_ENV_PREFIX, 'Bot', name)
}

const WEBHOOK_HOSTS = ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com']

/*
 * The webhook URL is checked before use so a typo in the env can't send the
 * message, and the token in the URL, anywhere else than Discord.
 * Example: https://discord.com/api/webhooks/1234567890123456789/abc...
 */
export function getWebhookUrl(env: Env, name: unknown) {
  const { name: envName, secret } = resolveSecret(env, WEBHOOK_ENV_PREFIX, 'Webhook', name)
  let url: URL
  try {
    url = new URL(secret)
  } catch {
    throw new DiscordError('NOT_CONFIGURED', `${WEBHOOK_ENV_PREFIX}${envName} is not a valid URL.`)
  }
  const isDiscordWebhook =
    url.protocol === 'https:' && WEBHOOK_HOSTS.includes(url.hostname) && /^\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/.test(url.pathname)
  if (!isDiscordWebhook) {
    throw new DiscordError('NOT_CONFIGURED', `${WEBHOOK_ENV_PREFIX}${envName} is not a Discord webhook URL (https://discord.com/api/webhooks/<id>/<token>).`)
  }
  url.search = ''
  return { name: envName, url }
}

// Undefined when the variable is not set, meaning every server is allowed.
function getAllowedGuilds(env: Env): string[] | undefined {
  const raw = readEnv(env, ALLOWED_GUILDS_ENV)
  if (!raw) return undefined
  const ids = raw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id !== '')
  return ids.length > 0 ? ids : undefined
}

export function assertGuildAllowed(env: Env, guildId: string | undefined) {
  const allowed = getAllowedGuilds(env)
  if (!allowed) return
  if (!guildId || !allowed.includes(guildId)) {
    throw new DiscordError('GUILD_NOT_ALLOWED', `Server ${guildId ?? '(direct message)'} is not in ${ALLOWED_GUILDS_ENV}.`)
  }
}
