// Just enough of an iCalendar reader to check our own files (tests and check-dist).

const unescape = (value) =>
  value.replace(/\\([\\;,nN])/g, (_, char) => (char.toLowerCase() === 'n' ? '\n' : char))

/** Returns `{ headers, events }`, each an object of property name → value. Throws on broken files. */
export function parseCalendar(text) {
  if (!text.endsWith('\r\n')) throw new Error('last line is not closed with CRLF')
  if (/[^\r]\n/.test(text)) throw new Error('line break without CR')
  for (const line of text.split('\r\n')) {
    const bytes = new TextEncoder().encode(line).length
    if (bytes > 75) throw new Error(`line longer than 75 octets: ${line}`)
  }

  const lines = text.replace(/\r\n /g, '').trimEnd().split('\r\n')
  if (lines[0] !== 'BEGIN:VCALENDAR') throw new Error('does not start with BEGIN:VCALENDAR')
  if (lines.at(-1) !== 'END:VCALENDAR') throw new Error('does not end with END:VCALENDAR')

  const headers = {}
  const events = []
  let current = headers
  for (const line of lines.slice(1, -1)) {
    if (line === 'BEGIN:VEVENT') {
      if (current !== headers) throw new Error('nested VEVENT')
      events.push((current = {}))
      continue
    }
    if (line === 'END:VEVENT') {
      current = headers
      continue
    }
    const match = /^([A-Z-]+)((?:;[^:]+)?):(.*)$/.exec(line)
    if (!match) throw new Error(`not a property: ${line}`)
    const [, name, , value] = match
    if (name in current) throw new Error(`${name} appears twice`)
    current[name] = unescape(value)
  }
  if (current !== headers) throw new Error('VEVENT is never closed')

  for (const event of events) {
    for (const name of ['UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY']) {
      if (!event[name]) throw new Error(`event without ${name}`)
    }
    if (!/^\d{8}T\d{6}Z$/.test(event.DTSTAMP)) throw new Error(`bad DTSTAMP ${event.DTSTAMP}`)
    if (!(event.DTEND > event.DTSTART)) throw new Error(`${event.SUMMARY} ends before it starts`)
  }
  return { headers, events }
}
