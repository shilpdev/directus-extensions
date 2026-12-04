import { API_BASE_URL, APP_BASE_URL, MAX_RATE_LIMIT_WAIT_MS, REQUEST_TIMEOUT_MS, USER_AGENT } from '../constants'
import { DiscordError } from './errors'

interface RequestOptions {
  method: 'GET' | 'POST'
  // A path under the API, e.g. "/channels/123/messages", or a full webhook URL.
  url: string | URL
  botToken?: string
  body?: unknown
  query?: Record<string, string | undefined>
  // Shown in the server's audit log next to the action.
  reason?: string
}

interface DiscordErrorBody {
  code?: number
  message?: string
  errors?: unknown
  retry_after?: number
}

/*
 * Discord nests field errors by path. This lists them in one line.
 * Example: { name: { _errors: [{ message: "Must be 100 or fewer in length." }] } }
 * -> "name: Must be 100 or fewer in length."
 */
function flattenFieldErrors(errors: unknown, path: string[] = []): string[] {
  if (typeof errors !== 'object' || errors === null) return []
  return Object.entries(errors).flatMap(([key, value]) => {
    if (key === '_errors' && Array.isArray(value)) {
      return value.map((error) => `${path.join('.') || 'request'}: ${error?.message ?? 'invalid'}`)
    }
    return flattenFieldErrors(value, [...path, key])
  })
}

function toDiscordError(status: number, body: DiscordErrorBody): DiscordError {
  const details = [body.message ?? `HTTP ${status}`, ...flattenFieldErrors(body.errors)].join(' ')
  const discordCode = body.code ? ` (Discord code ${body.code})` : ''

  if (status === 401) {
    return new DiscordError('UNAUTHORIZED', `Discord rejected the bot token or webhook URL${discordCode}. Check the env variable.`)
  }
  if (status === 403) {
    return new DiscordError('MISSING_PERMISSIONS', `${details}${discordCode}. Check the bot's permissions in that server and channel.`)
  }
  if (status === 404) {
    return new DiscordError('NOT_FOUND', `${details}${discordCode}. Check the ID, and that the bot is in that server.`)
  }
  if (status === 429) {
    return new DiscordError('RATE_LIMITED', `Discord rate limit hit, retry after ${body.retry_after ?? '?'} seconds.`)
  }
  return new DiscordError('DISCORD_ERROR', `${details}${discordCode}`)
}

function buildUrl(target: string | URL, query: RequestOptions['query']): URL {
  const url = target instanceof URL ? new URL(target) : new URL(API_BASE_URL + target)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, value)
  }
  return url
}

async function readBody(response: Response): Promise<any> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { message: text.slice(0, 200) }
  }
}

export async function discordRequest<T>(options: RequestOptions, isRetry = false): Promise<T> {
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT }
  if (options.botToken) headers.Authorization = `Bot ${options.botToken}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  // Header values must be ASCII, so the reason is URL encoded as Discord expects.
  if (options.reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(options.reason)

  let response: Response
  try {
    response = await fetch(buildUrl(options.url, options.query), {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    // The message of a fetch error never holds the URL, so the webhook token stays out of the logs.
    throw new DiscordError('REQUEST_FAILED', `Could not reach Discord: ${(error as Error).message}`)
  }

  const body = await readBody(response)
  if (response.ok) return body as T

  const waitMs = Math.ceil(Number(body.retry_after ?? 0) * 1000)
  if (response.status === 429 && !isRetry && waitMs <= MAX_RATE_LIMIT_WAIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, waitMs))
    return discordRequest<T>(options, true)
  }

  throw toDiscordError(response.status, body)
}

export interface DiscordChannel {
  id: string
  type: number
  name?: string
  guild_id?: string
  parent_id?: string | null
}

export interface DiscordMessage {
  id: string
  channel_id: string
  guild_id?: string
  webhook_id?: string
}

export function getChannel(channelId: string, botToken: string) {
  return discordRequest<DiscordChannel>({ method: 'GET', url: `/channels/${channelId}`, botToken })
}

// Link that opens the channel, thread or message in Discord.
export function toAppUrl(guildId: string | undefined, channelId: string, messageId?: string): string {
  const parts = [APP_BASE_URL, guildId ?? '@me', channelId, messageId].filter(Boolean)
  return parts.join('/')
}
