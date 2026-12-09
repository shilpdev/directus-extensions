import { ALLOWED_MENTIONS, MAX_CONTENT_LENGTH, MAX_EMBEDS, MESSAGE_FLAGS } from '../constants'
import { invalidOption } from './errors'
import { toBoolean, toObjectArray, toText } from './options'

export interface MessageOptions {
  content?: unknown
  embeds?: unknown
  allowed_mentions?: unknown
  silent?: unknown
  suppress_embeds?: unknown
}

export interface MessagePayload {
  content?: string
  embeds?: Record<string, unknown>[]
  allowed_mentions: { parse: string[]; replied_user: boolean }
  flags?: number
}

export function hasMessage(options: MessageOptions): boolean {
  return toText(options.content) !== undefined || toObjectArray(options.embeds, 'Embeds') !== undefined
}

// The message body shared by bots and webhooks, and by the first message of a thread.
export function buildMessage(options: MessageOptions): MessagePayload {
  const content = toText(options.content)
  const embeds = toObjectArray(options.embeds, 'Embeds')

  if (!content && !embeds) throw invalidOption('Content or Embeds is required.')
  if (content && content.length > MAX_CONTENT_LENGTH) {
    throw invalidOption(`Content is ${content.length} characters, Discord allows ${MAX_CONTENT_LENGTH}.`)
  }
  if (embeds && embeds.length > MAX_EMBEDS) {
    throw invalidOption(`Discord allows up to ${MAX_EMBEDS} embeds per message.`)
  }

  const mentionKey = toText(options.allowed_mentions) ?? 'none'
  const parse = ALLOWED_MENTIONS[mentionKey]
  if (!parse) throw invalidOption(`Unknown Allowed Mentions "${mentionKey}".`)

  let flags = 0
  if (toBoolean(options.silent)) flags |= MESSAGE_FLAGS.suppressNotifications
  if (toBoolean(options.suppress_embeds)) flags |= MESSAGE_FLAGS.suppressEmbeds

  return {
    content,
    embeds,
    // A reply pings its author only when user mentions are allowed.
    allowed_mentions: { parse, replied_user: parse.includes('users') },
    flags: flags || undefined,
  }
}
