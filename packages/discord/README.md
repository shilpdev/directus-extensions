# @shilp.dev/directus-discord

A Directus extension bundle with **flow operations** for Discord:

- **Discord: Send Message** to a channel or a thread, with a bot or a webhook.
- **Discord: Create Channel** in a server.
- **Discord: Create Thread** in a channel, or a post in a forum channel.

It works with any number of bots, webhooks and servers. Tokens and webhook URLs live in environment variables, and flows only refer to them by name.

## Requirements

- Directus 11 or newer.
- A Discord bot, a webhook, or both:
  - **Webhook**: enough when you only send messages to a few fixed channels. No bot needed.
  - **Bot**: needed to create channels and threads, to reply to messages, and to send to any channel by its ID.

## Install

In your Directus project:

```bash
npm install @shilp.dev/directus-discord
```

Then set the environment variables below and restart Directus. With Docker, add the package to your image (e.g. `RUN pnpm install @shilp.dev/directus-discord` in a Dockerfile based on `directus/directus`).

To install it by hand, copy `package.json` and the built `dist` folder to `extensions/directus-discord` and restart Directus.

This bundle has a server-side part (it calls the Discord API), so it isn't sandboxed. The Directus Marketplace only lists such extensions when `MARKETPLACE_TRUST=all` is set; installing from npm works either way.

## Configuration

Restart Directus after changing these.

| Variable | Description |
| --- | --- |
| `SHILP_DISCORD_BOT_TOKEN_<NAME>` | Token of the bot called `<NAME>`. Add one variable per bot, e.g. `SHILP_DISCORD_BOT_TOKEN_MAIN` and `SHILP_DISCORD_BOT_TOKEN_CLIENT_A`. |
| `SHILP_DISCORD_WEBHOOK_<NAME>` | URL of the webhook called `<NAME>`, e.g. `SHILP_DISCORD_WEBHOOK_ALERTS=https://discord.com/api/webhooks/...`. Add one variable per webhook. |
| `SHILP_DISCORD_ALLOWED_GUILDS` | Optional. Comma separated server IDs that bots may act on. Empty = any server the bot is in. |

In an operation, the **Bot** or **Webhook** option takes the `<NAME>`. It is not case-sensitive and dashes work too, so `client-a` finds `SHILP_DISCORD_BOT_TOKEN_CLIENT_A`. Leave it empty when only one bot (or webhook) is configured.

`SHILP_DISCORD_ALLOWED_GUILDS` stops a flow from acting in a server it shouldn't, e.g. when a bot is in several clients' servers. It applies to bots only. A webhook already belongs to one channel, so setting its URL is the permission.

### Setting up a bot

1. Create an application at https://discord.com/developers/applications, open **Bot**, and copy the token into `SHILP_DISCORD_BOT_TOKEN_<NAME>`.
2. Under **OAuth2 > URL Generator**, pick the `bot` scope and these permissions, then open the URL to add the bot to each server:
   - View Channels, Send Messages, Send Messages in Threads, Read Message History (to reply): for Send Message.
   - Create Public Threads, Create Private Threads: for Create Thread.
   - Manage Channels: for Create Channel.
3. Copy server, channel and message IDs with **Developer Mode** on (User Settings > Advanced), then right click > Copy ID.

The same bot can be in many servers. Channel and thread IDs are unique across Discord, so Send Message and Create Thread need only the channel ID; Create Channel also needs the server ID.

### Setting up a webhook

In Discord, open **Channel Settings > Integrations > Webhooks > New Webhook**, and copy its URL into `SHILP_DISCORD_WEBHOOK_<NAME>`. The URL is a secret: anyone who has it can post to that channel.

## Operations

All ID and text options accept flow data, e.g. `{{ $trigger.payload.channel_id }}`. A blank value, including `"undefined"` from flow data that doesn't exist, means "not set".

When the form shows a yellow notice, the choice you made needs a bot or a webhook in the environment, and the notice names the variable.

### Discord: Send Message

| Option | Description |
| --- | --- |
| Send Via | `Bot` (default) or `Webhook`. |
| Bot | Bot only. Bot name, see above. |
| Channel ID | Bot only. A channel or a thread. |
| Reply To Message ID | Bot only. Sends the message as a reply. |
| Webhook | Webhook only. Webhook name, see above. |
| Thread ID | Webhook only. A thread in the webhook's channel. Empty = the channel itself. |
| Forum Post Title | Webhook only, for forum channels. Starts a new post with the message as its first message. |
| Username / Avatar URL | Webhook only. Override the webhook's name and picture for this message. |
| Content | Up to 2000 characters, Markdown supported. |
| Embeds | JSON array of up to 10 [embed objects](https://discord.com/developers/docs/resources/message#embed-object). Content or Embeds is required. |
| Allowed Mentions | `None` (default) / `Users` / `Users & Roles` / `Everyone`. Who the message may ping. The default keeps flow data from pinging `@everyone`. |
| Silent | Send without push notifications. |
| Suppress Embeds | Hide link previews. |

Output:

```json
{
  "id": "1234567890123456789",
  "channel_id": "1234567890123456789",
  "guild_id": "1234567890123456789",
  "url": "https://discord.com/channels/<guild>/<channel>/<message>",
  "sent_via": "bot",
  "sender": "MAIN"
}
```

### Discord: Create Channel

Bot only.

| Option | Description |
| --- | --- |
| Bot | Bot name. |
| Server ID | The server to create the channel in. |
| Name | Up to 100 characters. Discord lowercases text channel names and turns spaces into dashes. |
| Type | `Text` (default) / `Announcement` / `Forum` / `Voice` / `Stage` / `Category`. |
| Category ID | Optional parent category. Not for categories. |
| Topic | Text, announcement and forum channels. |
| Slowmode | Seconds between messages per member, `0` to `21600`. Text, forum, voice and stage channels. |
| Age-Restricted (NSFW) | Not for categories. |
| Permission Overwrites | Optional JSON array of [overwrite objects](https://discord.com/developers/docs/resources/channel#overwrite-object), e.g. to make the channel private to a role. |
| Reason | Shown in the server's audit log. |

Output: `{ id, name, type, guild_id, parent_id, url, bot }`

### Discord: Create Thread

Bot only.

| Option | Description |
| --- | --- |
| Bot | Bot name. |
| Channel ID | The parent channel: text, announcement or forum. |
| Name | Up to 100 characters. For forums, the post title. |
| Type | `Public` (default) or `Private`. Private only works in text channels and without a starting message. |
| Members Can Invite | Private only. Lets members who aren't moderators add others. Default on. |
| Start From Message ID | Public only, not for forums. Attaches the thread to that message. |
| Content | First message in the thread. Required for forum channels. |
| Allowed Mentions | Same as Send Message, for the first message. |
| Forum Tag IDs | Forum only. Comma separated, up to 5. |
| Auto Archive | `1 hour` / `24 hours` (default) / `3 days` / `1 week` of inactivity. |
| Slowmode | Seconds, `0` to `21600`. |
| Reason | Shown in the server's audit log. |

The operation reads the parent channel first and picks the right kind of thread for it: a forum post, an announcement thread, or a normal thread.

Output: `{ id, name, type, parent_id, guild_id, message_id, url, bot }`. `message_id` is the first message, or `null` when there is none.

## Errors

A failed operation fails the flow step with one of these codes in the message:

| Code | Meaning |
| --- | --- |
| `NOT_CONFIGURED` | The bot or webhook named in the flow has no env variable, or the webhook URL is not a Discord webhook URL. |
| `INVALID_OPTION` | An option is missing or wrong, e.g. an ID that isn't a Discord ID, or content over 2000 characters. |
| `GUILD_NOT_ALLOWED` | The server is not in `SHILP_DISCORD_ALLOWED_GUILDS`. |
| `UNAUTHORIZED` | Discord rejected the bot token or webhook URL. |
| `MISSING_PERMISSIONS` | The bot lacks a permission in that server or channel. |
| `NOT_FOUND` | The channel, message or server doesn't exist, or the bot isn't in it. |
| `RATE_LIMITED` | Discord asked to wait longer than 10 seconds. Shorter rate limits are waited out and retried once. |
| `DISCORD_ERROR` / `REQUEST_FAILED` | Any other Discord error, or Discord could not be reached. |

Tokens and webhook URLs never appear in error messages.

## License

[MIT](LICENSE) © 7Span
