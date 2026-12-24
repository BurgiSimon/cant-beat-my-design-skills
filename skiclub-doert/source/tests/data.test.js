import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { chronicle, club, contactLink, instagramUrl, navLinks } from '../src/data/club.js'
import { PISTES, events, pendingEvents } from '../src/data/events.js'
import { gallery, photo } from '../src/data/photos.js'
import { parseISODate } from '../src/utils/date.js'

const duplicates = (list) => list.filter((item, i) => list.indexOf(item) !== i)
const all = [...events, ...pendingEvents]

describe('agenda (src/data/events.js)', () => {
  test('ids are unique and work in URLs and file names', () => {
    const ids = all.map((event) => event.id)
    expect(duplicates(ids)).toEqual([])
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/)
  })

  test.each(events.map((event) => [event.id, event]))('%s has a real date', (_id, event) => {
    expect(event.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // 2027-02-30 would silently become 2 March
    expect(parseISODate(event.date).toISOString().slice(0, 10)).toBe(event.date)
  })

  test.each(all.map((event) => [event.id, event]))('%s is complete', (_id, event) => {
    expect(Object.keys(PISTES)).toContain(event.piste)
    for (const field of ['title', 'location', 'pisteNote', 'description']) {
      expect(event[field]?.trim()).toBeTruthy()
    }
    expect(event.public).toBeBoolean()
    for (const fact of event.facts ?? []) expect(fact).toHaveLength(2)
  })

  test('events without a date say when, at most one event is featured', () => {
    for (const event of pendingEvents) expect(event.when).toBeTruthy()
    expect(events.filter((event) => event.featured).length).toBeLessThanOrEqual(1)
  })
})

describe('gallery (src/data/photos.js)', () => {
  test('every photo exists, once, with an alt text and a caption', () => {
    expect(gallery.length).toBeGreaterThan(0)
    expect(duplicates(gallery.map((item) => item.file))).toEqual([])
    for (const item of gallery) {
      expect(item.picture.img.src).toBe(`${item.file}.jpg`)
      expect(item.alt.length).toBeGreaterThan(10)
      expect(item.caption.length).toBeGreaterThan(3)
    }
  })

  test('the wall has no holes: its tiles fill whole rows of three and of six', () => {
    const cells = { big: 4, wide: 2 }
    const sum = gallery.reduce((total, item) => total + (cells[item.size] ?? 1), 0)
    expect(sum % 6).toBe(0)
  })

  test('a typo in a file name is reported', () => {
    expect(() => photo('gibts-nicht')).toThrow('gibts-nicht.jpg')
  })
})

describe('club (src/data/club.js)', () => {
  test('the club did not shrink below its founders', () => {
    expect(club.members).toBeGreaterThanOrEqual(club.founders)
  })

  test('navigation ids are unique', () => {
    expect(duplicates(navLinks.map((link) => link.id))).toEqual([])
  })

  test('the chronicle is in order', () => {
    const years = chronicle.map((entry) => Number(entry.year.match(/\d{4}/)[0]))
    expect(years).toEqual(years.toSorted())
  })

  test('contact buttons always lead somewhere', () => {
    const { href, kind } = contactLink('Hallo & grüezi')
    if (club.contact.email) expect(href).toEndWith('?subject=Hallo%20%26%20gr%C3%BCezi')
    else expect(kind === 'instagram' ? href : '#agenda').toBe(instagramUrl || '#agenda')
  })
})

test('Swiss spelling: no ß anywhere in the content', () => {
  expect(JSON.stringify([club, all, gallery])).not.toContain('ß')
})

test('the social preview exists', () => {
  expect(existsSync(new URL('../public/og-image.jpg', import.meta.url))).toBeTrue()
})
