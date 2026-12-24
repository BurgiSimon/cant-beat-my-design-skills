import { afterEach, describe, expect, test } from 'bun:test'
import { countdownLabel, dateParts, daysUntil, splitByDate, toISODate } from '../src/utils/date.js'

const TZ = process.env.TZ
afterEach(() => {
  process.env.TZ = TZ ?? 'Etc/UTC'
})

describe('dateParts', () => {
  test('spells out a date the Swiss way', () => {
    expect(dateParts('2027-03-06')).toEqual({
      day: 6,
      weekday: 'Sa',
      month: 'März',
      short: 'Sa, 6. März',
    })
  })

  test('is the same as Intl for every day of a leap year', () => {
    const intl = new Intl.DateTimeFormat('de-CH', {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    })
    for (let day = 0; day < 366; day++) {
      const date = new Date(Date.UTC(2028, 0, 1 + day))
      expect(dateParts(date.toISOString().slice(0, 10)).short).toBe(
        intl.format(date).replace('.,', ','),
      )
    }
  })
})

describe('toISODate', () => {
  test('uses the calendar day of the visitor, not UTC', () => {
    const justAfterMidnightInZurich = new Date('2027-03-05T23:30:00Z')
    process.env.TZ = 'Europe/Zurich'
    expect(toISODate(justAfterMidnightInZurich)).toBe('2027-03-06')
    process.env.TZ = 'America/New_York'
    expect(toISODate(justAfterMidnightInZurich)).toBe('2027-03-05')
  })
})

describe('daysUntil', () => {
  test('counts calendar days, whatever the time of day', () => {
    process.env.TZ = 'Europe/Zurich'
    expect(daysUntil('2027-03-06', new Date('2027-03-05T00:01:00+01:00'))).toBe(1)
    expect(daysUntil('2027-03-06', new Date('2027-03-05T23:59:00+01:00'))).toBe(1)
    expect(daysUntil('2027-03-06', new Date('2027-03-06T23:59:00+01:00'))).toBe(0)
    expect(daysUntil('2027-03-06', new Date('2027-03-07T00:01:00+01:00'))).toBe(-1)
  })

  test('across the turn of the year', () => {
    expect(daysUntil('2027-01-10', new Date(2026, 11, 31, 12))).toBe(10)
    expect(daysUntil('2026-12-31', new Date(2027, 0, 1, 12))).toBe(-1)
  })

  test('across the change to summer time (a day of 23 hours)', () => {
    process.env.TZ = 'Europe/Zurich'
    expect(daysUntil('2027-03-29', new Date('2027-03-27T23:30:00+01:00'))).toBe(2)
  })

  test('across 29 February', () => {
    expect(daysUntil('2028-03-01', new Date(2028, 1, 28, 12))).toBe(2)
    expect(daysUntil('2027-03-01', new Date(2027, 1, 28, 12))).toBe(1)
  })
})

test('countdownLabel', () => {
  expect([-1, 0, 1, 2, 75].map(countdownLabel)).toEqual([
    'vorbei',
    'heute!',
    'morgen!',
    'noch 2 Tage',
    'noch 75 Tage',
  ])
})

describe('splitByDate', () => {
  const list = [{ date: '2027-08-15' }, { date: '2027-01-10' }, { date: '2027-03-06' }]
  const dates = (events) => events.map((event) => event.date)

  test('sorts both halves; an event of today is still upcoming', () => {
    const { upcoming, past } = splitByDate(list, new Date(2027, 2, 6, 22))
    expect(dates(upcoming)).toEqual(['2027-03-06', '2027-08-15'])
    expect(dates(past)).toEqual(['2027-01-10'])
  })

  test('leaves the original list alone', () => {
    const before = dates(list)
    splitByDate(list, new Date(2027, 0, 1))
    expect(dates(list)).toEqual(before)
  })

  test('copes with an empty agenda', () => {
    expect(splitByDate([], new Date())).toEqual({ upcoming: [], past: [] })
  })
})
