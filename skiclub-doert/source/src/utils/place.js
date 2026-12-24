/**
 * Splits a location of src/data/events.js: «Melchsee-Frutt OW» → `{ name, canton }`,
 * «Paradisli, Kestenholz» → `{ name, town }`. Anything else («folgt noch») is no place a map could
 * find and gives null.
 */
export function parsePlace(location) {
  const [, resort, canton] = /^(\p{Lu}[^,]*?) (\p{Lu}{2})$/u.exec(location ?? '') ?? []
  if (resort) return { name: resort, canton }
  const [, name, town] = /^(\p{Lu}[^,]*), (\p{Lu}[^,]*)$/u.exec(location ?? '') ?? []
  return name ? { name, town } : null
}
