// All photos live in src/assets/photos. At build time vite-imagetools turns every file into AVIF in four
// widths, WebP in two for browsers without AVIF (iOS before 16) and a tiny blurred placeholder, all
// without metadata. To add a photo: drop the .jpg into the folder and add an entry to `gallery` below.

const avif = import.meta.glob('../assets/photos/*.jpg', {
  eager: true,
  import: 'default',
  query: '?w=400;800;1200;1600&format=avif&as=srcset',
})

const webp = import.meta.glob('../assets/photos/*.jpg', {
  eager: true,
  import: 'default',
  query: '?w=800;1200&format=webp&as=picture',
})

const placeholders = import.meta.glob('../assets/photos/*.jpg', {
  eager: true,
  import: 'default',
  query: '?w=24&format=webp&quality=40&inline',
})

/** Returns `{ picture, placeholder }` for a file name in src/assets/photos. */
export function photo(name) {
  const key = `../assets/photos/${name}.jpg`
  if (!webp[key]) throw new Error(`Foto nicht gefunden: ${name}.jpg`)
  const { img, sources } = webp[key]
  const picture = { img, sources: { avif: dedupe(avif[key]), ...sources } }
  return { picture, placeholder: placeholders[key] }
}

/** Photos narrower than the largest sizes come out twice at their original width; list them once. */
function dedupe(srcset) {
  const byWidth = new Map(srcset.split(', ').map((entry) => [entry.split(' ')[1], entry]))
  return [...byWidth.values()].join(', ')
}

/**
 * The photo wall in showing order. `focus` ('x% y%') says what a square crop must not lose, `size` makes
 * a tile larger: 'big' is 2 × 2, 'wide' 2 × 1. On the phone the wall is three squares wide.
 */
export const gallery = [
  {
    file: 'skitag-wolken',
    alt: 'Drei Skifahrer unter einer dichten Wolkendecke im Hochgebirge',
    caption: 'Wolkendecke? Pischte isch Pischte.',
    focus: '35% 58%',
  },
  {
    file: 'skitag-grat',
    size: 'big',
    alt: 'Skiclub-Mitglieder auf einem verschneiten Grat mit Bergpanorama',
    caption: 'Gratwanderung\u00a0– aber mit Ski.',
    focus: '42% 55%',
  },
  {
    file: 'skibrille',
    alt: 'Blick durch eine Skibrille mit Skiclub-Sticker auf verschneite Berge',
    caption: 'Durchblick mit Club-Sticker.',
    focus: '78% 22%',
  },
  {
    file: 'skitag-zwerge',
    size: 'wide',
    alt: 'Gruppenfoto auf der Piste zwischen bunten Zwergen-Figuren',
    caption: 'Sieben Aufnahmegesuche. Leider alle zu klein.',
    focus: '52% 58%',
  },
  {
    file: 'chestehouz-schanzenbau',
    alt: 'Zwei Mitglieder schaufeln im Neuschnee eine Schanze',
    caption: 'Schanzenbau, Chestehouzer Art.',
    focus: '55% 45%',
  },
  {
    file: 'paradisli-aussicht',
    alt: 'Festgäste vor der Paradisli-Hütte unter grossen Eichen, im Hintergrund der Jura',
    caption: 'Das Paradisli: Eiche, Hütte, Jura-Blick.',
    focus: '60% 68%',
  },
  {
    file: 'herbst-feuer',
    alt: 'Herbstabend mit Feuerstelle, Festbänken und Mitgliedern im Wald',
    caption: 'Herbst-Höck am Feuer.',
    focus: '38% 55%',
  },
  {
    file: 'skitag-doert',
    alt: 'Sechs Skifahrer am Pistenrand schauen in dieselbe Richtung, zwei davon zeigen dramatisch dorthin',
    caption: '«Dört!»\u00a0– Was genau, weiss heute niemand mehr.',
    focus: '40% 55%',
  },
  {
    file: 'skitag-sessellift',
    alt: 'Skifahrer bei einer Pause neben dem Sessellift, Sonne und Bergpanorama',
    caption: 'Kurze Lagebesprechung vor der nächsten Abfahrt.',
    focus: '62% 60%',
  },
  {
    file: 'chestehouz-feuer',
    size: 'wide',
    alt: 'Gruppe am Feuer im verschneiten Kestenholz',
    caption: 'Après-Ski in Chestehouz: Feuer statt Hütte.',
    focus: '52% 55%',
  },
  {
    file: 'flyer-season-end-2025',
    alt: 'Flyer der Season End Party 2025 mit Gondel und Skifahrer',
    caption: 'Flyer Season End Party 2025\u00a0– Karfreitag im Schlachthaus.',
    focus: '50% 5%',
  },
  {
    file: 'paradisli-brunnen',
    alt: 'Brunnentrog voller Eis und Getränkedosen',
    caption: 'Kühlsystem: Brunnentrog plus Eis. Swiss Engineering.',
    focus: '45% 72%',
  },
  {
    file: 'paradisli-fest',
    alt: 'Volle Festbänke am Paradislifest vor der Holzhütte mit alten Ski an der Wand',
    caption: 'Paradislifest: volle Bänke, volle Teller.',
    focus: '55% 70%',
  },
].map((item) => ({ ...item, ...photo(item.file) }))
