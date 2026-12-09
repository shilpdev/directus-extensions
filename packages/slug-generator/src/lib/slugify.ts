// Turns any text into a slug: lowercase, words joined by "-".
// "India's Got Latent" → "indias-got-latent", "F.I.R." → "fir", "Café & Bar" → "cafe-and-bar".
// Letters of other scripts (for example Devanagari) are kept as they are.
export function slugify(input: string, maxLength?: number | null): string {
  let slug = input
    .normalize('NFKD')
    // Drop accents from Latin letters only, so marks that other scripts need are kept
    .replace(/([a-zA-Z])\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/&/g, ' and ')
    // Apostrophes and dots join the letters around them instead of splitting words
    .replace(/['‘’`".]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')

  if (maxLength && slug.length > maxLength) {
    slug = slug.slice(0, maxLength).replace(/-+$/, '')
  }

  return slug
}
