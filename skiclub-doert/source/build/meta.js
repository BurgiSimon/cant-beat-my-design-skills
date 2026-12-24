// Title, social preview, structured data, sitemap, robots.txt and web app manifest – all derived from
// src/data, so nothing has to be kept in sync by hand. Pure functions (tested in tests/meta.test.js).
import { parsePlace } from '../src/utils/place.js'
import { OG_IMAGE, PREVIEW, SITE_URL, TAGLINE, THEME_COLOR } from './site.js'

const absolute = (path) => new URL(path, SITE_URL).href
const plain = (text) => text.replace(/\s+/g, ' ').trim() // also turns non-breaking spaces into normal ones

const germanList = new Intl.ListFormat('de', { type: 'conjunction' })

/** Public events from today on, soonest first. */
export function publicEvents(events, today) {
  return events
    .filter((event) => event.public && event.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function pageTitle(club) {
  return `${club.name} – ${TAGLINE}`
}

export function pageDescription(club, events, today) {
  const names = [...new Set(publicEvents(events, today).map((event) => event.title))]
  const who = `Der ${club.name}: ${club.members} Kollegen aus ${club.dialectName}, gegründet ${club.founded}.`
  return names.length
    ? `${who} Auf der Agenda: ${germanList.format(names)}.`
    : `${who} Skitage, Feste und ein legendärer Jass.`
}

/**
 * schema.org place for an event – only for locations we can state as a fact:
 * «Melchsee-Frutt OW» or «Paradisli, Kestenholz». Anything else («Ort folgt») gives null.
 */
export function eventPlace(location, club) {
  const address = (locality, region) => ({
    '@type': 'PostalAddress',
    addressLocality: locality,
    ...(region && { addressRegion: region }),
    addressCountry: 'CH',
  })

  const { name, canton, town } = parsePlace(location) ?? {}
  if (canton) return { '@type': 'Place', name, address: address(name, canton) }

  const home = parsePlace(club.place)
  if (!town || town !== home.name) return null
  return { '@type': 'Place', name, address: address(home.name, home.canton) }
}

export function structuredData({ club, instagramUrl, events, today }) {
  const home = parsePlace(club.place)
  const organizer = { '@type': 'SportsOrganization', '@id': absolute('#verein') }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        ...organizer,
        name: club.name,
        sport: 'Skiing',
        foundingDate: String(club.founded),
        url: SITE_URL,
        logo: absolute('icon-512.png'),
        ...(instagramUrl && { sameAs: [instagramUrl] }),
        address: {
          '@type': 'PostalAddress',
          addressLocality: home.name,
          addressRegion: home.canton,
          addressCountry: 'CH',
        },
      },
      {
        '@type': 'WebSite',
        '@id': absolute('#website'),
        name: club.name,
        url: SITE_URL,
        inLanguage: 'de-CH',
        publisher: { '@id': organizer['@id'] },
      },
      ...publicEvents(events, today).map((event) => {
        const location = eventPlace(event.location, club)
        return {
          '@type': 'Event',
          '@id': absolute(`#anlass-${event.id}`),
          name: event.title,
          description: plain(event.description),
          startDate: event.date,
          eventStatus: 'https://schema.org/EventScheduled',
          eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
          ...(location && { location }),
          organizer: { ...organizer, name: club.name, url: SITE_URL },
          url: absolute(`#anlass-${event.id}`), // its entry in the agenda
        }
      }),
    ],
  }
}

/** Tag descriptors for Vite's transformIndexHtml. */
export function headTags(data) {
  const { club, events, today } = data
  const title = pageTitle(club)
  const image = absolute(OG_IMAGE.file)
  const meta = (attrs) => ({ tag: 'meta', attrs, injectTo: 'head' })
  const property = (name, content) => meta({ property: name, content: String(content) })

  return [
    {
      tag: 'title',
      children: title.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
      injectTo: 'head',
    },
    meta({ name: 'description', content: pageDescription(club, events, today) }),
    meta({ name: 'robots', content: PREVIEW ? 'noindex' : 'max-image-preview:large' }),
    // on wider screens the page is white at the top
    meta({ name: 'theme-color', content: THEME_COLOR, media: '(max-width: 759px)' }),
    meta({ name: 'apple-mobile-web-app-title', content: 'Skiclub' }),
    { tag: 'link', attrs: { rel: 'canonical', href: SITE_URL }, injectTo: 'head' },
    property('og:type', 'website'),
    property('og:locale', 'de_CH'),
    property('og:site_name', club.name),
    property('og:title', title),
    property(
      'og:description',
      `${club.members} Kollegen aus ${club.dialectName}. Skitage, Feste und ein legendärer Jass – mit mehr Plausch als Ehrgeiz.`,
    ),
    property('og:url', SITE_URL),
    property('og:image', image),
    property('og:image:type', 'image/jpeg'),
    property('og:image:width', OG_IMAGE.width),
    property('og:image:height', OG_IMAGE.height),
    property('og:image:alt', OG_IMAGE.alt),
    meta({ name: 'twitter:card', content: 'summary_large_image' }),
    meta({ name: 'twitter:image:alt', content: OG_IMAGE.alt }),
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      // a "</script>" inside the data must not end the block
      children: JSON.stringify(structuredData(data)).replace(/</g, '\\u003c'),
      injectTo: 'head',
    },
  ]
}

export function manifest(club) {
  return {
    name: club.name,
    short_name: 'Skiclub',
    description: TAGLINE,
    lang: 'de-CH',
    // relative to the manifest itself: also right on a sub-path
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

export function sitemap(lastModified) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}</loc>
    <lastmod>${lastModified.toISOString().slice(0, 10)}</lastmod>
  </url>
</urlset>
`
}

export function robots() {
  return `# FIS-Regel 1 gilt auch für Roboter: Rücksicht auf die anderen Pistenbenützer.
User-agent: *
Allow: /

Sitemap: ${absolute('sitemap.xml')}
`
}
