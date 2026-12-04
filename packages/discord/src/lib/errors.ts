export class DiscordError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(`[${code}] ${message}`)
    this.name = 'DiscordError'
  }

  /*
   * Directus stores a rejected step with JSON.stringify, which skips the
   * non-enumerable `message` of an Error. Without this the flow logs would
   * show only `code` and `name`.
   */
  toJSON() {
    return { name: this.name, code: this.code, message: this.message }
  }
}

export function invalidOption(message: string) {
  return new DiscordError('INVALID_OPTION', message)
}
