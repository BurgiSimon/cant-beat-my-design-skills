// Central club facts. Edit here – the whole site picks it up.

export const club = {
  name: 'Skiclub Kestenholz',
  dialectName: 'Chestehouz',
  place: 'Kestenholz SO',
  founded: 2023,
  founders: 8,
  members: 18,
  minAge: 18,
  season: '2026/27',

  contact: {
    // Optional. If set, the «Mitmachen» buttons become mailto: links; otherwise they go to Instagram.
    email: '',
    instagram: 'skiclub_kestenholz',
  },
}

export const instagramUrl = club.contact.instagram
  ? `https://www.instagram.com/${club.contact.instagram}/`
  : ''

export const navLinks = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'heimspiel', label: 'Heimspiel' },
  { id: 'ueber-uns', label: 'Club' },
  { id: 'galerie', label: 'Fotos' },
  { id: 'mitmachen', label: 'Mitmachen' },
]

/** Short chronicle of the club. */
export const chronicle = [
  { year: '2023', text: 'Acht Kollegen gründen den Skiclub Kestenholz.' },
  { year: '2025', text: 'Season End Party am Karfreitag im Schlachthaus.' },
  {
    year: 'Jan. 2026',
    text: 'Neuschnee in Chestehouz: Schanze geschaufelt, halber Skilift eröffnet.',
  },
  { year: '2026', text: '3. GV im Pöstli, Kappel – alle einstimmig wiedergewählt. Bravo!' },
  {
    year: '2027',
    text: 'Premiere: der erste öffentliche Chestehouzer Skitag.',
  },
]

/** The boards on the signpost. Like on a hiking sign the right-hand side says how long it takes. */
export const disciplines = [
  { title: 'Skifahre', text: 'Intern, und neu einer für alle', time: '2–3 Tage', piste: 'blue' },
  { title: 'Feschte', text: 'Season End, Paradisli, eigene Bar', time: 'bis spät', piste: 'red' },
  { title: 'Jasse', text: 'Der einzige Wettkampf, der zählt', time: 'todernst', piste: 'black' },
  { title: 'Zäme sii', text: 'Vereinsreise, GV, Höcks', time: 'immer', piste: 'yellow' },
]

/** What the two in the hero are shouting. A tap makes them say the next one. */
export const pointingCaptions = [
  'Dört! Neuschnee!',
  'Dört isch d’Bar.',
  'Wo isch dr Lift?',
  'Lueg, e Gönner!',
  'Dr Präsi het gseit: links.',
]

/**
 * Where a contact button leads: e-mail if the club has an address, otherwise an Instagram DM
 * via the profile, otherwise the agenda ("talk to us at the next event").
 * Returns `{ href, kind, attrs }` – spread `attrs` onto the <a> (new tab for Instagram).
 */
export function contactLink(subject) {
  if (club.contact.email) {
    return {
      href: `mailto:${club.contact.email}?subject=${encodeURIComponent(subject)}`,
      kind: 'mail',
      attrs: {},
    }
  }
  if (instagramUrl) {
    return { href: instagramUrl, kind: 'instagram', attrs: { target: '_blank', rel: 'noopener' } }
  }
  return { href: '#agenda', kind: 'agenda', attrs: {} }
}
