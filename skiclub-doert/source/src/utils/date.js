// Event dates are plain calendar dates (YYYY-MM-DD). They are handled in UTC so that no
// timezone can shift them by a day. Names are spelled out here instead of using Intl: the page is
// prerendered, and Node and the browser must come up with exactly the same text.

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** Local calendar date of `now` as YYYY-MM-DD. */
export function toISODate(now) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const abbreviated = (month) => (month.length > 4 ? month.slice(0, 3) : month)

/** `{ day: 6, weekday: 'Sa', month: 'März', short: 'Sa, 6. März' }`, with the month as on a ticket */
export function dateParts(iso) {
  const date = parseISODate(iso)
  const day = date.getUTCDate()
  const weekday = WEEKDAYS[date.getUTCDay()]
  const month = MONTHS[date.getUTCMonth()]
  return { day, weekday, month: abbreviated(month), short: `${weekday}, ${day}. ${month}` }
}

/** Whole days from today (local) until the given ISO date. Negative = in the past. */
export function daysUntil(iso, now) {
  const today = parseISODate(toISODate(now))
  return Math.round((parseISODate(iso) - today) / 86_400_000)
}

export function countdownLabel(days) {
  if (days < 0) return 'vorbei'
  if (days === 0) return 'heute!'
  if (days === 1) return 'morgen!'
  return `noch ${days} Tage`
}

/** Splits events into upcoming (sorted) and past, relative to `now`. */
export function splitByDate(list, now) {
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date))
  return {
    upcoming: sorted.filter((e) => daysUntil(e.date, now) >= 0),
    past: sorted.filter((e) => daysUntil(e.date, now) < 0),
  }
}
