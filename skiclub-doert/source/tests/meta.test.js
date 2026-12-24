import { afterEach, describe, expect, test } from 'bun:test'
import {
  eventPlace,
  headTags,
  manifest,
  pageDescription,
  publicEvents,
  robots,
  sitemap,
  structuredData,
} from '../build/meta.js'
import { SITE_URL, buildDate } from '../build/site.js'
import { club, instagramUrl } from '../src/data/club.js'
import { events } from '../src/data/events.js'

const data = { club, instagramUrl, events, today: '2027-03-06' }

describe('buildDate', () => {
  const { BUILD_DATE } = process.env
  afterEach(() => {
    if (BUILD_DATE === undefined) delete process.env.BUILD_DATE
    else process.env.BUILD_DATE = BUILD_DATE
  })

  test('is the day in Switzerland, although CI runs on UTC', () => {
    delete process.env.BUILD_DATE
    expect(buildDate(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
    expect(buildDate(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01')
  })

  test('can be set, but not to nonsense', () => {
    process.env.BUILD_DATE = '2027-03-07'
    expect(buildDate()).toBe('2027-03-07')
    process.env.BUILD_DATE = 'morn'
    expect(() => buildDate()).toThrow('morn')
  })
})

describe('structured data', () => {
  const graph = structuredData(data)['@graph']
  const listed = graph.filter((node) => node['@type'] === 'Event')

  test('one event per public date from today on, soonest first', () => {
    const expected = events.filter((event) => event.public && event.date >= data.today)
    expect(listed.map((event) => event.startDate)).toEqual(expected.map((e) => e.date).sort())
    expect(publicEvents(events, '2099-01-01')).toEqual([])
  })

  test('internal events stay internal', () => {
    const internal = events.filter((event) => !event.public).map((event) => event.title)
    const names = structuredData({ ...data, today: '2000-01-01' })['@graph'].map((n) => n.name)
    for (const title of internal) expect(names).not.toContain(title)
  })

  test('organisation facts come from club.js', () => {
    expect(graph[0]).toMatchObject({
      '@type': 'SportsOrganization',
      name: club.name,
      foundingDate: String(club.founded),
      address: { addressLocality: 'Kestenholz', addressRegion: 'SO', addressCountry: 'CH' },
    })
  })

  test('places: only what we know', () => {
    expect(eventPlace('Melchsee-Frutt OW', club)).toMatchObject({
      name: 'Melchsee-Frutt',
      address: { addressLocality: 'Melchsee-Frutt', addressRegion: 'OW' },
    })
    expect(eventPlace('Paradisli, Kestenholz', club)).toMatchObject({
      name: 'Paradisli',
      address: { addressLocality: 'Kestenholz', addressRegion: 'SO' },
    })
    for (const unknown of ['Ort folgt', 'Skigebiet wird intern bekannt gegeben', '', undefined]) {
      expect(eventPlace(unknown, club)).toBeNull()
    }
  })

  test('cannot break out of its script tag', () => {
    const evil = [{ ...events[1], title: '</script><script>alert(1)</script>' }]
    const tags = headTags({ ...data, events: evil })
    const json = tags.find((tag) => tag.attrs?.type === 'application/ld+json').children
    expect(json).not.toContain('</script>')
    expect(JSON.parse(json)['@graph'].at(-1).name).toBe(evil[0].title)
  })
})

describe('description', () => {
  test('names the next public events and fits into a search result', () => {
    const text = pageDescription(club, events, '2026-12-21')
    expect(text).toContain(`${club.members} Kollegen`)
    for (const { title } of publicEvents(events, '2026-12-21')) expect(text).toContain(title)
    expect(text.length).toBeLessThanOrEqual(170)
  })

  test('still makes sense once every date is past', () => {
    expect(pageDescription(club, events, '2099-01-01')).toEndWith('ein legendärer Jass.')
  })
})

test('manifest, sitemap and robots.txt point to the right places', () => {
  expect(manifest(club)).toMatchObject({ name: club.name, short_name: 'Skiclub' })
  expect(manifest(club).icons.some((icon) => icon.purpose === 'maskable')).toBeTrue()
  expect(sitemap(new Date('2027-01-02T03:04:05Z'))).toContain('<lastmod>2027-01-02</lastmod>')
  expect(robots()).toContain(`Sitemap: ${SITE_URL}sitemap.xml`)
})
