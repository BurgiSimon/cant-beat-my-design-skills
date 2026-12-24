// Agenda – source: GV protocol 2026 (Traktandum «Anlässe»).
// Dates are ISO (YYYY-MM-DD). Past events are greyed out automatically, the next one is
// highlighted in the hero – so nothing needs to be touched when a date has passed.

/** Every event gets a piste colour – the Skiclub way of rating its difficulty. */
export const PISTES = {
  blue: { label: 'Blau', level: 'leicht' },
  red: { label: 'Rot', level: 'mittel' },
  black: { label: 'Schwarz', level: 'schwer' },
  yellow: { label: 'Gelb', level: 'Skiroute' },
}

export const events = [
  {
    id: 'skitag-januar-2027',
    title: '1. Skitag',
    date: '2027-01-10',
    public: false,
    location: 'Skigebiet wird intern bekannt gegeben',
    piste: 'red',
    pisteNote: 'Wadli nach der Sommerpause noch im Aufbau.',
    description: 'Der erste interne Skitag der Saison: Kanten schleifen, Kollegen treffen.',
  },
  {
    id: 'chestehouzer-skitag-2027',
    title: 'Chestehouzer Skitag',
    date: '2027-03-06',
    public: true,
    featured: true,
    sticker: 'Premiere!',
    location: 'Melchsee-Frutt OW',
    piste: 'blue',
    pisteNote: 'Wir fahren hin\u00a0– du fährst Ski.',
    description:
      'Unser erster öffentlicher Skitag! Ein ganzer Tag auf der Piste, zusammen mit uns.',
    facts: [
      ['Anreise', 'Hin- und Rückreise organisiert der Skiclub'],
      ['Für wen', 'Alle\u00a0– Mitglied oder nicht'],
      ['Anmeldung', 'Infos und Flyer folgen zeitnah'],
    ],
  },
  {
    id: 'season-end-party-2027',
    title: 'Season End Party',
    date: '2027-03-26',
    dayNote: 'Karfreitag',
    public: true,
    location: 'folgt noch',
    piste: 'black',
    pisteNote: 'Shotski-Gefahr. Nur für Geübte.',
    description: 'Der offizielle Saisonabschluss\u00a0– wie schon 2025 am Karfreitag.',
  },
  {
    id: 'paradislifest-2027',
    title: 'Paradislifest',
    date: '2027-08-15',
    public: true,
    location: 'Paradisli, Kestenholz',
    piste: 'blue',
    pisteNote: 'Für die ganze Familie.',
    description:
      'Festbänke unter der grossen Eiche, kalte Getränke aus dem Brunnentrog und die beste Aussicht im Gäu.',
  },
  {
    id: 'skiclub-jass-2027',
    title: 'Skiclub-Jass',
    date: '2027-10-08',
    public: true,
    location: 'folgt noch',
    piste: 'black',
    pisteNote: 'Hier wird’s ernst. Trumpf ist Pflicht.',
    description: 'Karten, Kollegen und ein langer Herbstabend.',
  },
]

/** Events without a fixed date yet. */
export const pendingEvents = [
  {
    id: 'vereinsreise-2027',
    title: 'Vereinsreise',
    when: 'Datum folgt',
    soon: ['Datum', 'folgt'],
    public: false,
    location: 'noch geheim (auch für uns)',
    piste: 'yellow',
    pisteNote: 'Skiroute\u00a0– noch unpräpariert.',
    description: 'Datum und Ziel werden zeitnah bekannt gegeben.',
  },
  {
    id: 'skiweekend-riederalp',
    title: 'Skiweekend Riederalp',
    when: 'Saison 2027/28',
    soon: ['Saison', '27/28'],
    public: false,
    location: 'Riederalp VS',
    piste: 'red',
    pisteNote: '2028 ist ein Schaltjahr\u00a0– also ein Tag mehr Ski!',
    description: 'Auf die nächste Saison verlegt. Die offizielle Begründung der GV:',
  },
]
